/**
 * Plain words for each escrow payment state, as both sides see them on a
 * contract. Keyed by the database's PaymentState values.
 */
export const PAYMENT_STATE_LABELS = {
  UNFUNDED: 'Not paid yet',
  FUNDING_PENDING: 'Waiting for payment',
  FUNDED: 'Held safely',
  RELEASE_PENDING: 'On its way to the freelancer',
  RELEASED: 'Paid to the freelancer',
  REFUND_PENDING: 'Being refunded',
  REFUNDED: 'Refunded to the client',
  FAILED: 'Payment failed',
  DISPUTED: 'In dispute',
} as const;

/** Badge colours: green once money reached someone, blue while held, grey otherwise. */
export function paymentStateTone(state: string): string {
  if (state === 'RELEASED' || state === 'REFUNDED') return 'bg-emerald-100 text-emerald-800';
  if (state === 'FUNDED' || state === 'RELEASE_PENDING' || state === 'REFUND_PENDING') return 'bg-blue-100 text-blue-800';
  if (state === 'FAILED' || state === 'DISPUTED') return 'bg-red-100 text-red-800';
  return 'bg-zinc-100 text-zinc-700';
}
