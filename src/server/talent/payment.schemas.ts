import { z } from 'zod';

/**
 * The bank is chosen from the provider's list by its code; the server looks
 * the name up itself so a payout account can never carry a made-up bank name.
 * The provider is the server's choice (the active one), never the client's.
 */
export const connectPaymentAccountSchema = z.object({
  bankCode: z.string().trim().regex(/^[A-Za-z0-9]{2,20}$/, 'Choose your bank from the list.'),
  accountNumber: z.string().trim().regex(/^\d{10}$/, 'Account number must contain exactly 10 digits'),
  currency: z.literal('NGN').default('NGN'),
}).strict();

export const initializePaymentSchema = z.object({
  milestoneId: z.string().trim().min(1).optional(),
  // Kept for backward-compatible clients, but the service validates it
  // against the engagement or milestone amount calculated on the server.
  amount: z.number().positive('Amount must be greater than 0').optional(),
  currency: z.literal('NGN').default('NGN'),
}).strict();

export const releasePaymentSchema = z.object({
  paymentId: z.string().min(1, 'Payment ID is required'),
});

export const requestRefundSchema = z.object({
  paymentId: z.string().min(1, 'Payment ID is required'),
  reason: z.string().trim().min(5, 'Reason must be at least 5 characters long').max(1000),
}).strict();

export type ConnectPaymentAccountInput = z.infer<typeof connectPaymentAccountSchema>;
export type InitializePaymentInput = z.infer<typeof initializePaymentSchema>;
export type ReleasePaymentInput = z.infer<typeof releasePaymentSchema>;
export type RequestRefundInput = z.infer<typeof requestRefundSchema>;

/** How a platform admin decides a dispute over held money. */
export const DISPUTE_OUTCOMES = ['PAY_PROFESSIONAL', 'REFUND_CLIENT', 'RESUME'] as const;

export const resolveDisputeSchema = z.object({
  outcome: z.enum(DISPUTE_OUTCOMES),
  note: z.string().trim().min(5, 'Add a short note on the decision.').max(1000),
}).strict();

export type ResolveDisputeInput = z.infer<typeof resolveDisputeSchema>;
