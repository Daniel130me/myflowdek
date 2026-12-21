import { NextRequest } from 'next/server';
import { handlePaymentWebhook } from '@/server/talent/payment-webhook.route';

/** Flutterwave webhooks. */
export async function POST(req: NextRequest) {
  return handlePaymentWebhook('FLUTTERWAVE', req);
}
