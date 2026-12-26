import webpush, { type PushSubscription as WebPushSubscription } from 'web-push';
import { db } from '@/server/db/client';

/**
 * Web Push delivery (the browser standard: Chrome, Edge, Firefox, Android,
 * and iPhone/iPad web apps added to the Home Screen). No per-message cost:
 * the browser makers' push services carry the messages.
 *
 * Configuration (all three, or push stays off and nothing else breaks):
 *   VAPID_PUBLIC_KEY   — shared with browsers when they subscribe
 *   VAPID_PRIVATE_KEY  — server only; signs each push
 *   VAPID_SUBJECT      — contact for the push services, e.g. mailto:hello@swiftermanager.com
 * Generate a key pair once with: npx web-push generate-vapid-keys
 */

/** What the service worker receives and turns into a notification. */
export interface PushPayload {
  title: string;
  body: string;
  /** Same-origin path opened when the notification itself is tapped. */
  url: string;
  /** Groups repeats: a newer push with the same tag replaces the older one. */
  tag?: string;
  /** Present for actionable nudges; the worker POSTs it with the chosen action. */
  nudge?: { token: string; actions: Array<{ action: string; title: string }> };
}

/** Push services answer these when a device has unsubscribed or the address expired. */
const GONE_STATUS_CODES = new Set([404, 410]);
/** Seconds a push service may hold a message for an offline device. A day: nudges go stale after that. */
const PUSH_TTL_SECONDS = 24 * 60 * 60;

interface VapidConfig { publicKey: string; privateKey: string; subject: string }

function readVapidConfig(): VapidConfig | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim();
  if (!publicKey || !privateKey || !subject) return null;
  return { publicKey, privateKey, subject };
}

/** The key browsers need to subscribe, or null while push is not configured. */
export function getPushPublicKey(): string | null {
  return readVapidConfig()?.publicKey ?? null;
}

let configuredFor: string | null = null;
function ensureConfigured(config: VapidConfig): void {
  // setVapidDetails validates the keys; do it once per key pair.
  if (configuredFor === config.publicKey) return;
  webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey);
  configuredFor = config.publicKey;
}

/**
 * Send one payload to every device a user has turned notifications on for.
 * Never throws: a push is a convenience on top of the in-app notice and the
 * email. Devices the push service reports as gone are removed in one query.
 */
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<void> {
  const config = readVapidConfig();
  if (!config) return;

  try {
    ensureConfigured(config);
    const devices = await db.pushSubscription.findMany({
      where: { userId },
      select: { id: true, endpoint: true, p256dh: true, auth: true },
    });
    if (devices.length === 0) return;

    const body = JSON.stringify(payload);
    const goneIds: string[] = [];
    const deliveredIds: string[] = [];
    await Promise.all(devices.map(async (device) => {
      const subscription: WebPushSubscription = {
        endpoint: device.endpoint,
        keys: { p256dh: device.p256dh, auth: device.auth },
      };
      try {
        await webpush.sendNotification(subscription, body, { TTL: PUSH_TTL_SECONDS, urgency: 'high' });
        deliveredIds.push(device.id);
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status && GONE_STATUS_CODES.has(status)) goneIds.push(device.id);
        else console.error('[push] delivery failed', status ?? '', (error as Error).message);
      }
    }));

    await Promise.all([
      goneIds.length ? db.pushSubscription.deleteMany({ where: { id: { in: goneIds } } }) : null,
      deliveredIds.length ? db.pushSubscription.updateMany({ where: { id: { in: deliveredIds } }, data: { lastUsedAt: new Date() } }) : null,
    ]);
  } catch (error) {
    console.error('[push] send failed', (error as Error).message);
  }
}
