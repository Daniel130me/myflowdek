import crypto from 'crypto';

/**
 * The contract every payment provider (Paystack, Flutterwave, the local
 * sandbox) fulfils, plus the small helpers they share.
 *
 * The payment service never talks to a provider's API directly: it picks a
 * provider from `payment-providers.ts` and calls this interface. Each stored
 * payment and payout account remembers which provider it belongs to, so a
 * record keeps working with its own provider even after the active one
 * changes.
 */

/** Providers that can be stored on a payment or payout account. */
export const PAYMENT_PROVIDER_IDS = ['PAYSTACK', 'FLUTTERWAVE', 'SANDBOX'] as const;
export type PaymentProviderId = (typeof PAYMENT_PROVIDER_IDS)[number];

export function isPaymentProviderId(value: unknown): value is PaymentProviderId {
  return typeof value === 'string' && (PAYMENT_PROVIDER_IDS as readonly string[]).includes(value);
}

/**
 * The fake sandbox provider is only ever available outside production and
 * only when explicitly switched on, so it can never answer a real payment.
 */
export function isPaymentSandboxEnabled() {
  return process.env.NODE_ENV !== 'production' && process.env.PAYMENTS_SANDBOX_ENABLED === 'true';
}

/** A bank a payout can be sent to, as the payment provider lists it. */
export interface PayoutBank {
  code: string;
  name: string;
}

export interface InitializeCheckoutInput {
  /** Our own unique reference for this payment; the provider echoes it back. */
  reference: string;
  engagementId: string;
  milestoneId?: string;
  /** Major units (e.g. 50000 for ₦50,000). */
  amount: number;
  currency: string;
  clientEmail: string;
  clientName?: string;
  /** Where the payer returns after checkout. */
  returnUrl: string;
}

export interface RegisterPayoutAccountInput {
  accountNumber: string;
  bankCode: string;
  /** Name to register the recipient under (the professional's name). */
  holderName: string;
  currency: string;
}

export interface RegisteredPayoutAccount {
  /** The provider's id for this recipient, or our own when it has none. */
  accountCode: string;
  accountNumberMasked: string;
  /** The holder's name as the bank has it, when the provider returns it. */
  accountName: string | null;
  /**
   * True when this provider needs the full account number again at payout
   * time (it keeps no recipient record of its own). The service then stores
   * the number encrypted; otherwise it is never stored.
   */
  needsAccountNumberForPayout: boolean;
}

export interface PayoutRecipient {
  accountCode: string;
  bankCode: string;
  /** Present only for providers that set `needsAccountNumberForPayout`. */
  accountNumber: string | null;
  holderName: string;
}

export interface PayoutTransferInput {
  /** Our own unique reference; transfer webhooks are matched on it. */
  reference: string;
  recipient: PayoutRecipient;
  amount: number;
  currency: string;
  reason: string;
}

export type ProviderTransferStatus = 'PENDING' | 'SUCCESS' | 'FAILED';

/**
 * A webhook after the provider has checked it came from them, reduced to
 * what the payment service acts on. `eventKey` is unique per provider event
 * and is used to process each delivery once.
 */
export type ProviderWebhookEvent =
  | {
      kind: 'charge_succeeded';
      eventKey: string;
      eventType: string;
      reference: string;
      /** Major units as a decimal string, or null when the payload had none. */
      amount: string | null;
      currency: string | null;
    }
  | { kind: 'transfer_succeeded' | 'transfer_failed'; eventKey: string; eventType: string; reference: string }
  | { kind: 'ignored'; eventKey: string; eventType: string };

export interface MarketplacePaymentProvider {
  readonly id: PaymentProviderId;

  /** Whether this provider has the keys it needs on this server. */
  isConfigured(): boolean;

  /** Banks that can receive payouts in this currency, sorted by name. */
  listPayoutBanks(currency: string): Promise<PayoutBank[]>;

  /** Check the account with the bank and register it as a payout recipient. */
  registerPayoutAccount(input: RegisterPayoutAccountInput): Promise<RegisteredPayoutAccount>;

  initializeCheckout(input: InitializeCheckoutInput): Promise<{ checkoutUrl: string }>;

  /**
   * Verify a webhook delivery and turn it into an event. Returns null when
   * the delivery can't be trusted (bad or missing signature).
   */
  parseWebhook(rawBody: string, headers: Headers): Promise<ProviderWebhookEvent | null>;

  releasePayout(input: PayoutTransferInput): Promise<{ status: ProviderTransferStatus }>;

  processRefund(input: { providerReference: string; amount: number }): Promise<{
    refundReference: string;
    status: 'APPROVED' | 'PENDING' | 'REJECTED';
  }>;
}

/** Thrown when a provider's API answers with an error or can't be reached. */
export class PaymentProviderError extends Error {
  constructor(provider: PaymentProviderId, message: string) {
    super(`[${provider}] ${message}`);
    this.name = 'PaymentProviderError';
  }
}

/** A provider call that takes longer than this is treated as failed. */
export const PROVIDER_REQUEST_TIMEOUT_MS = 20_000;

/**
 * JSON call to a provider API with the server's secret key and a timeout.
 * Returns the parsed body and whether the HTTP status was 2xx; the caller
 * decides what counts as success because each provider words it differently.
 */
export async function providerRequest(
  url: string,
  secretKey: string,
  init: { method?: 'GET' | 'POST'; body?: unknown } = {},
): Promise<{ ok: boolean; body: any }> {
  const response = await fetch(url, {
    method: init.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(PROVIDER_REQUEST_TIMEOUT_MS),
  });
  const body = await response.json().catch(() => null);
  return { ok: response.ok, body };
}

/** A key counts as set unless it is empty or a template placeholder. */
export function isUsableSecret(value: string | undefined): value is string {
  return Boolean(value && !value.includes('placeholder'));
}

/** "******6789": enough for the person to recognise their account. */
export function maskAccountNumber(accountNumber: string): string {
  return `******${accountNumber.slice(-4)}`;
}

/** One entry per bank code (providers can repeat a bank across pages), A to Z. */
export function dedupeAndSortBanks(banks: PayoutBank[]): PayoutBank[] {
  const byCode = new Map<string, PayoutBank>();
  for (const bank of banks) if (!byCode.has(bank.code)) byCode.set(bank.code, bank);
  return [...byCode.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Kobo (or another two-decimal minor unit) to a major-unit decimal string. */
export function minorToMajorString(minor: unknown): string | null {
  if (typeof minor !== 'number' || !Number.isSafeInteger(minor) || minor <= 0) return null;
  return (minor / 100).toFixed(2);
}

/** Constant-time string comparison, so a signature can't be guessed byte by byte. */
export function timingSafeEqualText(expected: string, received: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
