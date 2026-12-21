import crypto from 'crypto';
import {
  dedupeAndSortBanks,
  isUsableSecret,
  maskAccountNumber,
  PaymentProviderError,
  providerRequest,
  timingSafeEqualText,
  type InitializeCheckoutInput,
  type MarketplacePaymentProvider,
  type PayoutBank,
  type PayoutTransferInput,
  type ProviderTransferStatus,
  type ProviderWebhookEvent,
  type RegisterPayoutAccountInput,
  type RegisteredPayoutAccount,
} from './payment.provider';

const API_BASE = 'https://api.flutterwave.com/v3';

/** Flutterwave lists banks by country; payouts are offered in these currencies. */
const CURRENCY_COUNTRY: Record<string, string> = { NGN: 'NG' };

/** The header carrying the "secret hash" set in the Flutterwave dashboard. */
const WEBHOOK_HASH_HEADER = 'verif-hash';

const CHECKOUT_TITLE = 'Swifter Manager';

/** Flutterwave transfer states, mapped to ours. Anything else is still in progress. */
const TRANSFER_STATUS: Record<string, ProviderTransferStatus> = {
  SUCCESSFUL: 'SUCCESS',
  FAILED: 'FAILED',
};

/**
 * Flutterwave v3 (test keys start FLWSECK_TEST-, live keys FLWSECK-; the code
 * is the same for both).
 *
 * Two differences from Paystack shape this class:
 * - Flutterwave has no recipient code for bank payouts, so the account
 *   number is needed again at payout time (the service keeps it encrypted).
 * - Its webhook check is a shared secret, not a signature over the body, so
 *   every money event is confirmed again with Flutterwave's API before it is
 *   trusted.
 */
export interface FlutterwaveCredentials {
  secretKey: string | null;
  /** The "secret hash" set in the Flutterwave dashboard's webhook settings. */
  webhookHash: string | null;
}

export class FlutterwavePaymentProvider implements MarketplacePaymentProvider {
  readonly id = 'FLUTTERWAVE' as const;

  constructor(private credentials: FlutterwaveCredentials) {}

  isConfigured() {
    return isUsableSecret(this.credentials.secretKey ?? undefined);
  }

  private requireKey(): string {
    const key = this.credentials.secretKey ?? undefined;
    if (!isUsableSecret(key)) throw new PaymentProviderError(this.id, 'No Flutterwave secret key is set.');
    return key;
  }

  async listPayoutBanks(currency: string): Promise<PayoutBank[]> {
    const country = CURRENCY_COUNTRY[currency];
    if (!country) throw new PaymentProviderError(this.id, `Payouts in ${currency} are not supported.`);
    const { ok, body } = await providerRequest(`${API_BASE}/banks/${country}`, this.requireKey());
    if (!ok || body?.status !== 'success' || !Array.isArray(body.data)) {
      throw new PaymentProviderError(this.id, body?.message || 'Could not list banks.');
    }
    const banks = (body.data as Array<{ code?: unknown; name?: unknown }>)
      .filter((bank): bank is PayoutBank => typeof bank.code === 'string' && typeof bank.name === 'string')
      .map(({ code, name }) => ({ code, name }));
    return dedupeAndSortBanks(banks);
  }

  async registerPayoutAccount(input: RegisterPayoutAccountInput): Promise<RegisteredPayoutAccount> {
    // Resolving the account asks the bank for the holder's name; an unknown
    // account comes back as an error.
    const { ok, body } = await providerRequest(`${API_BASE}/accounts/resolve`, this.requireKey(), {
      method: 'POST',
      body: { account_number: input.accountNumber, account_bank: input.bankCode },
    });
    const accountName = body?.data?.account_name;
    if (!ok || body?.status !== 'success' || typeof accountName !== 'string' || !accountName.trim()) {
      throw new PaymentProviderError(this.id, body?.message || 'Could not confirm the account.');
    }
    return {
      // Flutterwave has no recipient id for this, so we make our own.
      accountCode: `flw-${crypto.randomBytes(12).toString('hex')}`,
      accountNumberMasked: maskAccountNumber(input.accountNumber),
      accountName: accountName.trim(),
      needsAccountNumberForPayout: true,
    };
  }

  async initializeCheckout(input: InitializeCheckoutInput) {
    const { ok, body } = await providerRequest(`${API_BASE}/payments`, this.requireKey(), {
      method: 'POST',
      body: {
        tx_ref: input.reference,
        amount: input.amount,
        currency: input.currency,
        redirect_url: input.returnUrl,
        customer: { email: input.clientEmail, name: input.clientName },
        customizations: { title: CHECKOUT_TITLE },
        meta: { engagementId: input.engagementId, milestoneId: input.milestoneId ?? null },
      },
    });
    if (!ok || body?.status !== 'success' || typeof body.data?.link !== 'string') {
      throw new PaymentProviderError(this.id, body?.message || 'Could not initialize checkout.');
    }
    return { checkoutUrl: body.data.link };
  }

  async parseWebhook(rawBody: string, headers: Headers): Promise<ProviderWebhookEvent | null> {
    const expected = this.credentials.webhookHash ?? undefined;
    const received = headers.get(WEBHOOK_HASH_HEADER);
    if (!isUsableSecret(expected) || !received || !timingSafeEqualText(expected, received)) return null;

    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return null;
    }
    const eventType = typeof payload?.event === 'string' ? payload.event : 'unknown';
    const id = payload?.data?.id;
    if (typeof id !== 'number' && typeof id !== 'string') {
      return { kind: 'ignored', eventKey: `${eventType}:${crypto.createHash('sha256').update(rawBody).digest('hex')}`, eventType };
    }
    const eventKey = `${eventType}:${id}`;

    // The payload only tells us where to look; the facts come from the API.
    if (eventType === 'charge.completed') {
      const charge = await this.fetchData(`${API_BASE}/transactions/${encodeURIComponent(String(id))}/verify`);
      if (charge.status !== 'successful' || typeof charge.tx_ref !== 'string') {
        return { kind: 'ignored', eventKey, eventType };
      }
      return {
        kind: 'charge_succeeded',
        eventKey,
        eventType,
        reference: charge.tx_ref,
        amount: majorAmountString(charge.amount),
        currency: typeof charge.currency === 'string' ? charge.currency : null,
      };
    }

    if (eventType === 'transfer.completed') {
      const transfer = await this.fetchData(`${API_BASE}/transfers/${encodeURIComponent(String(id))}`);
      const status = TRANSFER_STATUS[transfer.status];
      if (typeof transfer.reference !== 'string' || !status || status === 'PENDING') {
        return { kind: 'ignored', eventKey, eventType };
      }
      return {
        kind: status === 'SUCCESS' ? 'transfer_succeeded' : 'transfer_failed',
        eventKey,
        eventType,
        reference: transfer.reference,
      };
    }

    return { kind: 'ignored', eventKey, eventType };
  }

  async releasePayout(input: PayoutTransferInput) {
    if (!input.recipient.accountNumber) {
      throw new PaymentProviderError(this.id, 'The payout account has no stored account number.');
    }
    const { ok, body } = await providerRequest(`${API_BASE}/transfers`, this.requireKey(), {
      method: 'POST',
      body: {
        account_bank: input.recipient.bankCode,
        account_number: input.recipient.accountNumber,
        amount: input.amount,
        currency: input.currency,
        debit_currency: input.currency,
        narration: input.reason,
        reference: input.reference,
        beneficiary_name: input.recipient.holderName,
      },
    });
    if (!ok || body?.status !== 'success') {
      throw new PaymentProviderError(this.id, body?.message || 'Could not start the payout.');
    }
    return { status: TRANSFER_STATUS[body.data?.status] ?? 'PENDING' };
  }

  async processRefund(input: { providerReference: string; amount: number }) {
    // Refunds take Flutterwave's own transaction id, so look it up by our reference.
    const query = new URLSearchParams({ tx_ref: input.providerReference });
    const charge = await this.fetchData(`${API_BASE}/transactions/verify_by_reference?${query}`);
    if (typeof charge.id !== 'number' && typeof charge.id !== 'string') {
      throw new PaymentProviderError(this.id, 'Could not find the payment to refund.');
    }
    const { ok, body } = await providerRequest(
      `${API_BASE}/transactions/${encodeURIComponent(String(charge.id))}/refund`,
      this.requireKey(),
      { method: 'POST', body: { amount: input.amount } },
    );
    if (!ok || body?.status !== 'success') {
      throw new PaymentProviderError(this.id, body?.message || 'Could not start the refund.');
    }
    return {
      refundReference: String(body.data?.id ?? charge.id),
      status: body.data?.status === 'completed' ? 'APPROVED' as const : 'PENDING' as const,
    };
  }

  /** GET an API object and return its `data`, or throw so the caller can retry later. */
  private async fetchData(url: string): Promise<Record<string, any>> {
    const { ok, body } = await providerRequest(url, this.requireKey());
    if (!ok || body?.status !== 'success' || !body.data || typeof body.data !== 'object') {
      throw new PaymentProviderError(this.id, body?.message || 'Could not confirm the event with Flutterwave.');
    }
    return body.data;
  }
}

/** Flutterwave reports major units (50000 for ₦50,000). */
function majorAmountString(amount: unknown): string | null {
  const value = typeof amount === 'string' ? Number(amount) : amount;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return value.toFixed(2);
}
