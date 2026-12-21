import { z } from 'zod';

import { isPaymentCurrency, unsupportedCurrencyMessage } from '@/shared/payments/currency';

/**
 * A price's currency for opportunities, proposals and invitations. It must be
 * one the platform can fund, otherwise an accepted proposal becomes an
 * engagement nobody can pay.
 */
export const paymentCurrencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine(isPaymentCurrency, { error: issue => unsupportedCurrencyMessage(String(issue.input)) });
