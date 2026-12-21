import { NextRequest, NextResponse } from 'next/server';
import { ServiceError } from '@/server/http/errors';
import type { PaymentProviderId } from './payment.provider';
import { paymentService } from './payment.service';

/**
 * Shared body of the per-provider webhook routes. Each provider posts to its
 * own address, so we always know whose signature rules to check.
 *
 * Status codes matter here: 2xx tells the provider to stop retrying, so
 * anything we could not process (bad signature aside) answers 4xx/5xx and
 * the provider tries again later.
 */
export async function handlePaymentWebhook(providerId: PaymentProviderId, req: NextRequest) {
  try {
    const rawBody = await req.text();
    const result = await paymentService.handleWebhookEvent(providerId, rawBody, req.headers);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(`[payments] ${providerId} webhook error:`, error);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
