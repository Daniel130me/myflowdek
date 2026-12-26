import { NextResponse } from 'next/server';
import { requireAuthenticatedUser, authErrorResponse } from '@/server/auth/authorization';
import {
  pushSubscriptionSchema,
  removePushSubscriptionSchema,
  removePushSubscription,
  savePushSubscription,
} from '@/server/nudges/push-subscription.service';

/** POST /api/push/subscriptions — turn push notifications on for this device. */
export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const parsed = pushSubscriptionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid subscription' }, { status: 400 });
    }
    await savePushSubscription(user.id, parsed.data, request.headers.get('user-agent'));
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return authErrorResponse(error);
  }
}

/** DELETE /api/push/subscriptions — turn them off for this device. */
export async function DELETE(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const parsed = removePushSubscriptionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid request' }, { status: 400 });
    }
    await removePushSubscription(user.id, parsed.data.endpoint);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return authErrorResponse(error);
  }
}
