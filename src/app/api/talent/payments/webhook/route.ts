import { NextRequest } from 'next/server';
import { handlePaymentWebhook } from '@/server/talent/payment-webhook.route';

/** Paystack webhooks (this address predates Flutterwave, so it stays as is). */
export async function POST(req: NextRequest) {
  return handlePaymentWebhook('PAYSTACK', req);
}
