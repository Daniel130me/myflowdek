import { z } from 'zod';
import { db } from '@/server/db/client';

/** Generous caps: real values are far shorter; these only stop junk rows. */
const MAX_ENDPOINT_LENGTH = 2048;
const MAX_KEY_LENGTH = 256;
const MAX_USER_AGENT_LENGTH = 512;
/** Enough for a person's phone, laptop and work machine with room to spare. */
export const MAX_DEVICES_PER_USER = 10;

/** The browser's PushSubscription.toJSON() shape, validated. */
export const pushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(MAX_ENDPOINT_LENGTH).refine((url) => url.startsWith('https://'), 'Push endpoint must use HTTPS'),
  keys: z.object({
    p256dh: z.string().min(1).max(MAX_KEY_LENGTH),
    auth: z.string().min(1).max(MAX_KEY_LENGTH),
  }),
});

export const removePushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(MAX_ENDPOINT_LENGTH),
});

/**
 * Save (or refresh) this device for the signed-in user.
 *
 * Upserting on the endpoint means a device that changes hands moves to the
 * new account instead of notifying the old one. The oldest devices past
 * MAX_DEVICES_PER_USER are dropped so the list cannot grow without bound.
 */
export async function savePushSubscription(
  userId: string,
  input: z.infer<typeof pushSubscriptionSchema>,
  userAgent: string | null,
): Promise<void> {
  const data = {
    userId,
    p256dh: input.keys.p256dh,
    auth: input.keys.auth,
    userAgent: userAgent?.slice(0, MAX_USER_AGENT_LENGTH) ?? null,
  };
  await db.pushSubscription.upsert({
    where: { endpoint: input.endpoint },
    create: { endpoint: input.endpoint, ...data },
    update: data,
  });

  const stale = await db.pushSubscription.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    skip: MAX_DEVICES_PER_USER,
    select: { id: true },
  });
  if (stale.length > 0) {
    await db.pushSubscription.deleteMany({ where: { id: { in: stale.map((s) => s.id) } } });
  }
}

/** Forget this device. Scoped to the user, so nobody can unsubscribe someone else. */
export async function removePushSubscription(userId: string, endpoint: string): Promise<void> {
  await db.pushSubscription.deleteMany({ where: { userId, endpoint } });
}
