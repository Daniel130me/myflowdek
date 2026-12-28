/*
 * Swifter Manager service worker.
 *
 * What it does:
 *   1. Makes the app installable and gives it an offline page.
 *   2. Caches only files that are the same for everyone: the build's hashed
 *      JavaScript and CSS, the icons and the offline page. Pages and API
 *      answers are never cached, so one account's data can never be shown to
 *      another account on a shared device, and nobody sees stale data.
 *   3. Sends task changes made offline (the "outbox", written by the page)
 *      once the connection is back, even if the app is closed, using
 *      Background Sync where the browser has it.
 *   4. Shows push notifications, with Approve / Reject / "All on track"
 *      buttons that act without opening the app.
 *
 * A new version waits until the page asks it to take over (the page shows
 * "A new version is ready"), so an open page is never switched mid-task.
 *
 * Values marked SHARED must match src/shared/pwa/pwa-constants.ts;
 * src/shared/pwa/sw-contract.test.ts checks that they do.
 */

/* ------------------------------ Settings -------------------------------- */

/** Bump when the precached files or caching rules change; old caches are deleted. */
const CACHE_VERSION = 'v3'; // v3: new logo, so cached icons are replaced
const STATIC_CACHE = `swifter-static-${CACHE_VERSION}`;
const PRECACHE_CACHE = `swifter-precache-${CACHE_VERSION}`;

const OFFLINE_PATH = '/offline'; // SHARED
const PRECACHE_URLS = [OFFLINE_PATH, '/icons/icon-192.png', '/icons/badge-96.png', '/logo.svg'];
/** Same-origin paths whose files never change once built (hashed names). */
const IMMUTABLE_PREFIXES = ['/_next/static/', '/icons/'];
/** Keeps the static cache from growing without limit across many builds. */
const STATIC_CACHE_MAX_ENTRIES = 300;

const OUTBOX_DB_NAME = 'swifter-manager-outbox'; // SHARED
const OUTBOX_DB_VERSION = 1; // SHARED
const OUTBOX_STORE = 'requests'; // SHARED
const OUTBOX_SYNC_TAG = 'swifter-outbox'; // SHARED
/** A change that keeps failing is dropped after this many tries, and the person is told. */
const OUTBOX_MAX_ATTEMPTS = 8;
/** Changes older than this are dropped rather than overwrite newer work. */
const OUTBOX_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const MESSAGES = { skipWaiting: 'SKIP_WAITING', replayOutbox: 'REPLAY_OUTBOX', outboxReplayed: 'OUTBOX_REPLAYED' }; // SHARED

const ICON = '/icons/icon-192.png';
const BADGE = '/icons/badge-96.png';

/** Notification buttons that act without opening the app: where they post and what they say after. */
const BUTTON_ACTIONS = {
  approve: { endpoint: '/api/nudges/act', body: (token) => ({ token, decision: 'approve' }), done: 'Approved' },
  reject: { endpoint: '/api/nudges/act', body: (token) => ({ token, decision: 'reject' }), done: 'Rejected' },
  all_on_track: { endpoint: '/api/check-ins/act', body: (token) => ({ token, allOnTrack: true }), done: 'Checked in: all on track' },
};

/* --------------------------- Install / update --------------------------- */

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(PRECACHE_CACHE);
    await cache.addAll(PRECACHE_URLS);
    await precacheOfflinePageFiles(cache);
    // First install has no older version to protect: take over at once.
    // An update waits for the page's go-ahead (see 'message').
    if (!self.registration.active) await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = new Set([STATIC_CACHE, PRECACHE_CACHE]);
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('swifter-') && !keep.has(name)).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  // Only pages of this site can message their own worker, but check anyway.
  if (!event.source || new URL(event.source.url).origin !== self.location.origin) return;
  const type = event.data && event.data.type;
  if (type === MESSAGES.skipWaiting) self.skipWaiting();
  if (type === MESSAGES.replayOutbox) event.waitUntil(replayOutbox().catch(() => undefined));
});

/* -------------------------------- Fetch --------------------------------- */

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Pages: always from the network; the offline page when that fails.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => offlinePage()));
    return;
  }

  // Built files and icons never change under the same name: cache first.
  if (IMMUTABLE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(cacheFirst(request));
  }
  // Everything else (API answers, page data) goes straight to the network.
});

/**
 * The offline page needs its own styles and scripts to look right with no
 * connection. Their names change with every build, so read them from the
 * page itself. Best effort: the page is still readable without them.
 */
async function precacheOfflinePageFiles(precache) {
  try {
    const page = await precache.match(OFFLINE_PATH);
    if (!page) return;
    const html = await page.text();
    const files = [...new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) || [])];
    const statics = await caches.open(STATIC_CACHE);
    await Promise.all(files.map((file) => statics.add(file).catch(() => undefined)));
  } catch {
    // Ignore: a missing style file only makes the offline page plainer.
  }
}

async function offlinePage() {
  const cached = await caches.match(OFFLINE_PATH, { cacheName: PRECACHE_CACHE });
  return cached || new Response('You are offline.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  // Only complete, successful, same-origin answers are kept.
  if (response.ok && response.type === 'basic') {
    await cache.put(request, response.clone());
    trimCache(cache).catch(() => undefined);
  }
  return response;
}

/** Drop the oldest entries once the cache passes its limit (keys come in insertion order). */
async function trimCache(cache) {
  const keys = await cache.keys();
  const excess = keys.length - STATIC_CACHE_MAX_ENTRIES;
  for (let i = 0; i < excess; i++) await cache.delete(keys[i]);
}

/* ------------------------------- Outbox --------------------------------- */

self.addEventListener('sync', (event) => {
  if (event.tag === OUTBOX_SYNC_TAG) event.waitUntil(replayOutbox());
});

function openOutbox() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(OUTBOX_DB_NAME, OUTBOX_DB_VERSION);
    open.onupgradeneeded = () => {
      // Same schema as src/features/pwa/outbox.ts.
      if (!open.result.objectStoreNames.contains(OUTBOX_STORE)) {
        open.result.createObjectStore(OUTBOX_STORE, { keyPath: 'key' });
      }
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}

function storeRequest(db, mode, run) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(OUTBOX_STORE, mode);
    const result = run(tx.objectStore(OUTBOX_STORE));
    tx.oncomplete = () => resolve(result && 'result' in result ? result.result : undefined);
    tx.onerror = () => reject(tx.error);
  });
}

/** Who is signed in on this device now, or null. */
async function currentUserId() {
  const response = await fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) return null;
  const session = await response.json().catch(() => null);
  return (session && session.user && session.user.id) || null;
}

let replaying = null;

/**
 * Send queued changes, oldest first. Each change belongs to the account that
 * made it and is only sent while that same account is signed in here.
 * Throws when some changes still wait for the network, so Background Sync
 * tries again later.
 */
function replayOutbox() {
  // One run at a time: 'sync' and a page's message can arrive together.
  if (!replaying) replaying = runReplay().finally(() => { replaying = null; });
  return replaying;
}

async function runReplay() {
  const db = await openOutbox();
  const entries = (await storeRequest(db, 'readonly', (store) => store.getAll())) || [];
  if (entries.length === 0) return;

  let userId;
  try {
    userId = await currentUserId();
  } catch {
    throw new Error('offline'); // Still no connection: try again later.
  }

  const now = Date.now();
  const report = { sent: 0, notSaved: [] };
  let waiting = false;

  for (const entry of entries.sort((a, b) => a.createdAt - b.createdAt)) {
    if (now - entry.createdAt > OUTBOX_MAX_AGE_MS) {
      await removeEntry(db, entry.key);
      if (entry.userId === userId) report.notSaved.push({ label: entry.label, reason: 'It waited too long to be sent.' });
      continue;
    }
    // Someone else (or nobody) is signed in: leave it for its owner.
    if (entry.userId !== userId) continue;

    let response;
    try {
      response = await fetch(entry.url, {
        method: entry.method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(entry.body),
      });
    } catch {
      waiting = true;
      break; // Connection dropped again: stop and keep the rest in order.
    }

    if (response.ok) {
      await removeEntry(db, entry.key, entry.version);
      report.sent++;
    } else if (response.status === 401) {
      waiting = true;
      break; // Signed out meanwhile: keep everything for later.
    } else if (response.status === 429 || response.status >= 500) {
      const attempts = (entry.attempts || 0) + 1;
      if (attempts >= OUTBOX_MAX_ATTEMPTS) {
        await removeEntry(db, entry.key, entry.version);
        report.notSaved.push({ label: entry.label, reason: 'The server kept refusing it.' });
      } else {
        await storeRequest(db, 'readwrite', (store) => store.put({ ...entry, attempts }));
        waiting = true;
      }
    } else {
      // 4xx: deleted task, no access any more, or invalid. Retrying can't help.
      await removeEntry(db, entry.key, entry.version);
      const body = await response.json().catch(() => ({}));
      report.notSaved.push({ label: entry.label, reason: body.error || body.message || 'It was refused.' });
    }
  }

  if (report.sent > 0 || report.notSaved.length > 0) await tellPages(report);
  if (waiting) throw new Error('outbox still has changes waiting');
}

/** Remove an entry, unless the page changed it again while it was being sent. */
async function removeEntry(db, key, version) {
  await storeRequest(db, 'readwrite', (store) => {
    const get = store.get(key);
    get.onsuccess = () => {
      if (get.result && (version === undefined || get.result.version === version)) store.delete(key);
    };
  });
}

async function tellPages(report) {
  const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const page of pages) page.postMessage({ type: MESSAGES.outboxReplayed, ...report });
}

/* ---------------------------- Notifications ----------------------------- */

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
      badge: BADGE,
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
      badge: BADGE,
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
