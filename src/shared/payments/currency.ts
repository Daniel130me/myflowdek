/**
 * Currencies the Talent Network can actually take payment in.
 *
 * Shared by the server (validation) and the browser (form defaults and
 * pickers) so an opportunity, a proposal and the engagement made from it are
 * always in a currency that can be funded. Paystack funds NGN only at launch;
 * add a code here when a provider can fund it, and every form and check
 * follows.
 */
export const PAYMENT_CURRENCIES = ['NGN'] as const;

export type PaymentCurrency = (typeof PAYMENT_CURRENCIES)[number];

/** Default for new opportunities, proposals and invitations. */
export const DEFAULT_PAYMENT_CURRENCY: PaymentCurrency = PAYMENT_CURRENCIES[0];

export function isPaymentCurrency(value: string | null | undefined): value is PaymentCurrency {
  return PAYMENT_CURRENCIES.includes((value ?? '').toUpperCase() as PaymentCurrency);
}

/** Message shown when a currency can't be funded. */
export function unsupportedCurrencyMessage(currency: string): string {
  return `${currency} can't be paid through Swifter Manager yet. Use ${PAYMENT_CURRENCIES.join(' or ')}.`;
}
