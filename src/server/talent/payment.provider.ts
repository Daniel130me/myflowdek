import crypto from 'crypto';

export function isPaymentSandboxEnabled() {
  return process.env.NODE_ENV !== 'production' && process.env.PAYMENTS_SANDBOX_ENABLED === 'true';
}

export interface InitializeCheckoutInput {
  engagementId: string;
  milestoneId?: string;
  amount: number; // Major units (e.g. NGN 50000 or USD 100)
  currency: string;
  clientEmail: string;
  clientName?: string;
  callbackUrl?: string;
}

export interface PayoutTransferInput {
  engagementPaymentId: string;
  recipientAccountCode: string;
  amount: number;
  currency: string;
  reason: string;
}

/** A bank a payout can be sent to, as the payment provider lists it. */
export interface PayoutBank {
  code: string;
  name: string;
}

/**
 * Banks offered when the payment sandbox is on (no provider keys). Clearly
 * fake so a sandbox account can never be mistaken for a real one.
 */
export const SANDBOX_PAYOUT_BANKS: readonly PayoutBank[] = [
  { code: '001', name: 'Sandbox Test Bank' },
  { code: '002', name: 'Sandbox Second Bank' },
];

/** Paystack pages bank lists; this bounds the walk if its cursor misbehaves. */
const BANK_LIST_PAGE_SIZE = 100;
const BANK_LIST_MAX_PAGES = 10;

export interface MarketplacePaymentProvider {
  /** Banks that can receive payouts in this currency, sorted by name. */
  listPayoutBanks(currency: string): Promise<PayoutBank[]>;

  /**
   * Register a payout account. The provider checks the account with the bank
   * and returns the account holder's name as the bank has it, when known.
   */
  createProfessionalAccount(input: {
    userId: string;
    accountNumber: string;
    bankCode: string;
    bankName: string;
    businessName: string;
  }): Promise<{ accountCode: string; accountNumberMasked: string; accountName: string | null }>;

  initializeCheckout(input: InitializeCheckoutInput): Promise<{
    checkoutUrl: string;
    transactionReference: string;
  }>;

  verifyWebhookSignature(rawBody: string, signatureHeader: string): boolean;

  releasePayout(input: PayoutTransferInput): Promise<{
    transferReference: string;
    status: 'PENDING' | 'SUCCESS' | 'FAILED';
  }>;

  processRefund(input: { providerReference: string; amount?: number }): Promise<{
    refundReference: string;
    status: 'APPROVED' | 'PENDING' | 'REJECTED';
  }>;
}

export class PaystackPaymentProvider implements MarketplacePaymentProvider {
  private secretKey: string;
  private webhookSecret: string;

  constructor() {
    this.secretKey = process.env.PAYSTACK_SECRET_KEY || '';
    this.webhookSecret = process.env.PAYSTACK_WEBHOOK_SECRET || this.secretKey;
  }

  private hasConfiguredSecret() {
    return Boolean(this.secretKey && !this.secretKey.includes('placeholder'));
  }

  async listPayoutBanks(currency: string): Promise<PayoutBank[]> {
    if (this.hasConfiguredSecret()) {
      const banks: PayoutBank[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < BANK_LIST_MAX_PAGES; page += 1) {
        const query = new URLSearchParams({ currency, perPage: String(BANK_LIST_PAGE_SIZE), use_cursor: 'true' });
        if (cursor) query.set('next', cursor);
        const response = await fetch(`https://api.paystack.co/bank?${query}`, {
          headers: { Authorization: `Bearer ${this.secretKey}` },
        });
        const data = await response.json();
        if (!response.ok || !data.status || !Array.isArray(data.data)) {
          throw new Error(data.message || 'Paystack could not list banks.');
        }
        for (const bank of data.data as Array<{ code?: unknown; name?: unknown; active?: unknown; is_deleted?: unknown }>) {
          // Skip banks Paystack marks inactive or deleted: transfers to them fail.
          if (typeof bank.code !== 'string' || typeof bank.name !== 'string') continue;
          if (bank.active === false || bank.is_deleted === true) continue;
          banks.push({ code: bank.code, name: bank.name });
        }
        cursor = typeof data.meta?.next === 'string' && data.meta.next ? data.meta.next : null;
        if (!cursor) break;
      }
      return dedupeAndSortBanks(banks);
    }

    if (!isPaymentSandboxEnabled()) {
      throw new Error('Paystack is not configured and payment sandbox mode is disabled.');
    }
    return [...SANDBOX_PAYOUT_BANKS];
  }

  async createProfessionalAccount(input: {
    userId: string;
    accountNumber: string;
    bankCode: string;
    bankName: string;
    businessName: string;
  }): Promise<{ accountCode: string; accountNumberMasked: string; accountName: string | null }> {
    const masked = `******${input.accountNumber.slice(-4)}`;

    // In live mode with API key, call Paystack /transferrecipient endpoint
    if (this.hasConfiguredSecret()) {
      const response = await fetch('https://api.paystack.co/transferrecipient', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            type: 'nuban',
            name: input.businessName,
            account_number: input.accountNumber,
            bank_code: input.bankCode,
            currency: 'NGN',
          }),
      });
      const data = await response.json();
      if (!response.ok || !data.status || !data.data?.recipient_code) {
        throw new Error(data.message || 'Paystack could not create the transfer recipient.');
      }
      const accountName = data.data.details?.account_name;
      return {
        accountCode: data.data.recipient_code,
        accountNumberMasked: masked,
        accountName: typeof accountName === 'string' && accountName.trim() ? accountName.trim() : null,
      };
    }

    if (!isPaymentSandboxEnabled()) {
      throw new Error('Paystack is not configured and payment sandbox mode is disabled.');
    }

    const mockRecipientCode = `RCP_${crypto.randomBytes(8).toString('hex')}`;
    return {
      accountCode: mockRecipientCode,
      accountNumberMasked: masked,
      accountName: null,
    };
  }

  async initializeCheckout(input: InitializeCheckoutInput): Promise<{
    checkoutUrl: string;
    transactionReference: string;
  }> {
    const reference = `FLW_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    if (this.hasConfiguredSecret()) {
      const amountInKobo = Math.round(input.amount * 100);
      const response = await fetch('https://api.paystack.co/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: input.clientEmail,
            amount: amountInKobo,
            currency: input.currency || 'NGN',
            reference,
            callback_url: input.callbackUrl,
            metadata: {
              engagementId: input.engagementId,
              milestoneId: input.milestoneId,
            },
          }),
      });
      const data = await response.json();
      if (!response.ok || !data.status || !data.data?.authorization_url) {
        throw new Error(data.message || 'Paystack could not initialize checkout.');
      }
      return { checkoutUrl: data.data.authorization_url, transactionReference: reference };
    }

    if (!isPaymentSandboxEnabled()) {
      throw new Error('Paystack is not configured and payment sandbox mode is disabled.');
    }

    return {
      checkoutUrl: `/talent/engagements/${input.engagementId}?payment_ref=${reference}&funded=true`,
      transactionReference: reference,
    };
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string): boolean {
    if (!this.webhookSecret || this.webhookSecret.includes('placeholder')) {
      return isPaymentSandboxEnabled() && signatureHeader === 'swifter-manager-sandbox';
    }

    const hash = crypto
      .createHmac('sha512', this.webhookSecret)
      .update(rawBody)
      .digest('hex');

    return hash === signatureHeader;
  }

  async releasePayout(input: PayoutTransferInput): Promise<{
    transferReference: string;
    status: 'PENDING' | 'SUCCESS' | 'FAILED';
  }> {
    const transferCode = `TRF_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    if (this.hasConfiguredSecret()) {
      const amountInKobo = Math.round(input.amount * 100);
      const response = await fetch('https://api.paystack.co/transfer', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            source: 'balance',
            amount: amountInKobo,
            recipient: input.recipientAccountCode,
            reason: input.reason,
            reference: transferCode,
          }),
      });
      const data = await response.json();
      if (!response.ok || !data.status) {
        throw new Error(data.message || 'Paystack could not initiate the payout.');
      }
      return {
        transferReference: data.data?.transfer_code || transferCode,
        status: data.data?.status === 'success' ? 'SUCCESS' : 'PENDING',
      };
    }

    if (!isPaymentSandboxEnabled()) {
      throw new Error('Paystack is not configured and payment sandbox mode is disabled.');
    }

    return {
      transferReference: transferCode,
      status: 'SUCCESS',
    };
  }

  async processRefund(input: { providerReference: string; amount?: number }): Promise<{
    refundReference: string;
    status: 'APPROVED' | 'PENDING' | 'REJECTED';
  }> {
    if (this.hasConfiguredSecret()) {
      const response = await fetch('https://api.paystack.co/refund', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          transaction: input.providerReference,
          amount: input.amount == null ? undefined : Math.round(input.amount * 100),
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.status) {
        throw new Error(data.message || 'Paystack could not initiate the refund.');
      }
      return {
        refundReference: String(data.data?.id || data.data?.transaction?.reference || input.providerReference),
        status: data.data?.status === 'processed' ? 'APPROVED' : 'PENDING',
      };
    }

    if (!isPaymentSandboxEnabled()) {
      throw new Error('Paystack is not configured and payment sandbox mode is disabled.');
    }

    return { refundReference: `RFD_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`, status: 'APPROVED' };
  }
}

/** One entry per bank code (the provider can repeat a bank across pages), A to Z. */
export function dedupeAndSortBanks(banks: PayoutBank[]): PayoutBank[] {
  const byCode = new Map<string, PayoutBank>();
  for (const bank of banks) if (!byCode.has(bank.code)) byCode.set(bank.code, bank);
  return [...byCode.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export const defaultPaymentProvider = new PaystackPaymentProvider();
