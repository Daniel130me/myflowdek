import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/server/auth/authorization';
import { apiError } from '@/server/http/responses';
import { paymentService } from '@/server/talent/payment.service';
import { DEFAULT_PAYMENT_CURRENCY } from '@/shared/payments/currency';

/**
 * GET /api/talent/payments/banks
 *
 * Banks a professional can choose for payouts, from the payment provider
 * (cached on the server). Signed-in people only: the list is public data,
 * but serving it anonymously would let anyone spend the provider quota.
 */
export async function GET() {
  try {
    await requireAuthenticatedUser();
    const banks = await paymentService.listPayoutBanks(DEFAULT_PAYMENT_CURRENCY);
    return NextResponse.json({ banks, currency: DEFAULT_PAYMENT_CURRENCY });
  } catch (error) {
    return apiError(error, 'GET /api/talent/payments/banks');
  }
}
