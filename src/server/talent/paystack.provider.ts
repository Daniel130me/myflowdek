import crypto from 'crypto';
import {
  dedupeAndSortBanks,
  isUsableSecret,
  maskAccountNumber,
  minorToMajorString,
  PaymentProviderError,
  providerRequest,
  type InitializeCheckoutInput,
  type MarketplacePaymentProvider,
  type PayoutBank,
  type PayoutTransferInput,
  type ProviderWebhookEvent,
  type RegisterPayoutAccountInput,
  type RegisteredPayoutAccount,
  timingSafeEqualText,
} from './payment.provider';

const API_BASE = 'https://api.paystack.co';

/** Paystack pages bank lists; this bounds the walk if its cursor misbehaves. */
const BANK_LIST_PAGE_SIZE = 100;
const BANK_LIST_MAX_PAGES = 10;

const SIGNATURE_HEADER = 'x-paystack-signature';

/** Paystack transfer events and what they mean for a payout. */
const TRANSFER_EVENTS: Record<string, 'transfer_succeeded' | 'transfer_failed'> = {
  'transfer.success': 'transfer_succeeded',
  'transfer.failed': 'transfer_failed',
  // A reversed transfer returned the money to our balance: the payout failed.
  'transfer.reversed': 'transfer_failed',
};

/**
 * Paystack (test keys start sk_test_, live keys sk_live_; the code is the
 * same for both). Webhooks are signed with the secret key.
 */
export interface PaystackCredentials {
  secretKey: string | null;
  /** Paystack signs webhooks with the secret key; a separate value is only for older setups. */
  webhookSecret: string | null;
}

export class PaystackPaymentProvider implements MarketplacePaymentProvider {
  readonly id = 'PAYSTACK' as const;

  constructor(private credentials: PaystackCredentials) {}

  isConfigured() {
    return isUsableSecret(this.credentials.secretKey ?? undefined);
  }

  private requireKey(): string {
    const key = this.credentials.secretKey ?? undefined;
    if (!isUsableSecret(key)) throw new PaymentProviderError(this.id, 'No Paystack secret key is set.');
    return key;
  }

  async listPayoutBanks(currency: string): Promise<PayoutBank[]> {
    const key = this.requireKey();
    const banks: PayoutBank[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < BANK_LIST_MAX_PAGES; page += 1) {
      const query = new URLSearchParams({ currency, perPage: String(BANK_LIST_PAGE_SIZE), use_cursor: 'true' });
      if (cursor) query.set('next', cursor);
      const { ok, body } = await providerRequest(`${API_BASE}/bank?${query}`, key);
      if (!ok || !body?.status || !Array.isArray(body.data)) {
        throw new PaymentProviderError(this.id, body?.message || 'Could not list banks.');
      }
      for (const bank of body.data as Array<{ code?: unknown; name?: unknown; active?: unknown; is_deleted?: unknown }>) {
        if (typeof bank.code !== 'string' || typeof bank.name !== 'string') continue;
        // Transfers to banks Paystack marks inactive or deleted fail.
        if (bank.active === false || bank.is_deleted === true) continue;
        banks.push({ code: bank.code, name: bank.name });
      }
      cursor = typeof body.meta?.next === 'string' && body.meta.next ? body.meta.next : null;
      if (!cursor) break;
    }
    return dedupeAndSortBanks(banks);
  }

  async registerPayoutAccount(input: RegisterPayoutAccountInput): Promise<RegisteredPayoutAccount> {
    // Creating a NUBAN recipient makes Paystack confirm the account with the
    // bank; the recipient code is all a later transfer needs.
    const { ok, body } = await providerRequest(`${API_BASE}/transferrecipient`, this.requireKey(), {
      method: 'POST',
      body: {
        type: 'nuban',
        name: input.holderName,
        account_number: input.accountNumber,
        bank_code: input.bankCode,
        currency: input.currency,
      },
    });
    if (!ok || !body?.status || typeof body.data?.recipient_code !== 'string') {
      throw new PaymentProviderError(this.id, body?.message || 'Could not create the transfer recipient.');
    }
    const accountName = body.data.details?.account_name;
    return {
      accountCode: body.data.recipient_code,
      accountNumberMasked: maskAccountNumber(input.accountNumber),
      accountName: typeof accountName === 'string' && accountName.trim() ? accountName.trim() : null,
      needsAccountNumberForPayout: false,
    };
  }

  async initializeCheckout(input: InitializeCheckoutInput) {
    const { ok, body } = await providerRequest(`${API_BASE}/transaction/initialize`, this.requireKey(), {
      method: 'POST',
      body: {
        email: input.clientEmail,
        amount: Math.round(input.amount * 100),
        currency: input.currency,
        reference: input.reference,
        callback_url: input.returnUrl,
        metadata: { engagementId: input.engagementId, milestoneId: input.milestoneId },
      },
    });
    if (!ok || !body?.status || typeof body.data?.authorization_url !== 'string') {
      throw new PaymentProviderError(this.id, body?.message || 'Could not initialize checkout.');
    }
    return { checkoutUrl: body.data.authorization_url };
  }

  async parseWebhook(rawBody: string, headers: Headers): Promise<ProviderWebhookEvent | null> {
    const secret = (this.credentials.webhookSecret || this.credentials.secretKey) ?? undefined;
    const signature = headers.get(SIGNATURE_HEADER);
    if (!isUsableSecret(secret) || !signature) return null;

    const expected = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
    if (!timingSafeEqualText(expected, signature)) return null;

    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return null;
    }
    const eventType = typeof payload?.event === 'string' ? payload.event : 'unknown';
    const data = payload?.data ?? {};
    // Paystack ids are only unique within one kind of object, so the event
    // type is part of the key.
    const eventKey = `${eventType}:${data.id ?? crypto.createHash('sha256').update(rawBody).digest('hex')}`;
    const reference = typeof data.reference === 'string' ? data.reference : null;

    if (eventType === 'charge.success' && reference) {
      return {
        kind: 'charge_succeeded',
        eventKey,
        eventType,
        reference,
        amount: minorToMajorString(data.amount),
        currency: typeof data.currency === 'string' ? data.currency : null,
      };
    }
    const transferKind = TRANSFER_EVENTS[eventType];
    if (transferKind && reference) return { kind: transferKind, eventKey, eventType, reference };
    return { kind: 'ignored', eventKey, eventType };
  }

  async releasePayout(input: PayoutTransferInput) {
    const { ok, body } = await providerRequest(`${API_BASE}/transfer`, this.requireKey(), {
      method: 'POST',
      body: {
        source: 'balance',
        amount: Math.round(input.amount * 100),
        recipient: input.recipient.accountCode,
        reason: input.reason,
        reference: input.reference,
      },
    });
    if (!ok || !body?.status) {
      throw new PaymentProviderError(this.id, body?.message || 'Could not start the payout.');
    }
    const status = body.data?.status;
    return { status: status === 'success' ? 'SUCCESS' as const : status === 'failed' ? 'FAILED' as const : 'PENDING' as const };
  }

  async processRefund(input: { providerReference: string; amount: number }) {
    const { ok, body } = await providerRequest(`${API_BASE}/refund`, this.requireKey(), {
      method: 'POST',
      body: { transaction: input.providerReference, amount: Math.round(input.amount * 100) },
    });
    if (!ok || !body?.status) {
      throw new PaymentProviderError(this.id, body?.message || 'Could not start the refund.');
    }
    return {
      refundReference: String(body.data?.id ?? input.providerReference),
      status: body.data?.status === 'processed' ? 'APPROVED' as const : 'PENDING' as const,
    };
  }
}
