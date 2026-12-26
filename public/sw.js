/*
 * Swifter Manager service worker — push notifications only.
 *
 * It deliberately does NOT cache pages or API responses: the app's data
 * must always be fresh, and a caching worker is a common source of
 * "stuck on an old version" bugs. Its only jobs:
 *   1. show a push as a notification, with Approve / Reject buttons for
 *      approval nudges (browsers that support buttons: Chrome, Edge,
 *      Firefox, Android; iPhone shows the notification without buttons);
 *   2. carry out a button tap without opening the app;
 *   3. open the right page when the notification itself is tapped.
 *
 * Action ids match the server: 'approve' / 'reject' (NUDGE_PUSH_ACTIONS) and
 * 'all_on_track' / 'answer' (CHECK_IN_PUSH_ACTIONS).
 */

const ICON = '/logo.svg';
/** Buttons that act without opening the app: where they post and what they say after. */
const BUTTON_ACTIONS = {
  approve: { endpoint: '/api/nudges/act', body: (token) => ({ token, decision: 'approve' }), done: 'Approved' },
  reject: { endpoint: '/api/nudges/act', body: (token) => ({ token, decision: 'reject' }), done: 'Rejected' },
  all_on_track: { endpoint: '/api/check-ins/act', body: (token) => ({ token, allOnTrack: true }), done: 'Checked in: all on track' },
};

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let payload;
  try {
    payload = event.data ? event.data.json() : null;
  } catch {
    payload = null;
  }
  if (!payload || !payload.title) return;

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body || '',
      icon: ICON,
      badge: ICON,
      tag: payload.tag,
      // Replace an older notification with the same tag quietly.
      renotify: false,
      // Keep actionable nudges on screen until answered.
      requireInteraction: Boolean(payload.nudge),
      actions: payload.nudge ? payload.nudge.actions : [],
      data: { url: payload.url || '/', token: payload.nudge ? payload.nudge.token : null },
    }),
  );
});

/** Only same-origin paths are ever opened, whatever the payload says. */
function safeUrl(path) {
  try {
    const url = new URL(path, self.location.origin);
    return url.origin === self.location.origin ? url.href : self.location.origin;
  } catch {
    return self.location.origin;
  }
}

async function openOrFocus(path) {
  const target = safeUrl(path);
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of windows) {
    if (client.url === target && 'focus' in client) return client.focus();
  }
  return self.clients.openWindow(target);
}

async function act(action, data) {
  const spec = BUTTON_ACTIONS[action];
  try {
    const response = await fetch(spec.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(spec.body(data.token)),
    });
    if (!response.ok) throw new Error('act failed');
    await self.registration.showNotification(spec.done, {
      body: 'Saved. No need to open the app.',
      icon: ICON,
      tag: 'nudge-confirmation',
    });
  } catch {
    // Already answered, expired, or offline: open the one-tap page, which explains.
    await openOrFocus(data.url);
  }
}

self.addEventListener('notificationclick', (event) => {
  const data = event.notification.data || {};
  event.notification.close();
  if (Object.prototype.hasOwnProperty.call(BUTTON_ACTIONS, event.action) && data.token) {
    event.waitUntil(act(event.action, data));
    return;
  }
  // Any other button (e.g. 'answer') or a tap on the notification opens its page.
  event.waitUntil(openOrFocus(data.url || '/'));
});
