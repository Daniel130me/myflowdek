/**
 * The offline outbox (page side).
 *
 * When a task change can't reach the server, it is kept in IndexedDB on this
 * device and the service worker sends it once the connection returns (see
 * public/sw.js, "Outbox"). Only task field changes are queued: they set
 * values (status, dates, owner…), so sending one twice is harmless. Creating
 * or deleting things still needs a connection.
 *
 * Each change is tied to the account that made it; the worker only sends it
 * while that account is signed in, and signing out clears this device's
 * queue.
 *
 * Several changes to one task while offline become one entry (later fields
 * win), so the server receives the final state once.
 */
import { OUTBOX_DB_NAME, OUTBOX_DB_VERSION, OUTBOX_STORE, OUTBOX_SYNC_TAG, SERVICE_WORKER_URL, SW_MESSAGES } from '@/shared/pwa/pwa-constants';

export interface OutboxEntry {
  /** One entry per person and thing changed, e.g. "user1:task:abc". */
  key: string;
  userId: string;
  url: string;
  method: 'PATCH';
  body: Record<string, unknown>;
  /** Shown if the change can't be saved, e.g. "a task change". */
  label: string;
  createdAt: number;
  /** Bumped on every merge, so the worker never deletes a newer version it didn't send. */
  version: number;
  attempts?: number;
}

/** Who is signed in on this page; set by ServiceWorkerRegistrar from the session. */
let currentUserId: string | null = null;
const listeners = new Set<() => void>();

export function setOutboxUser(userId: string | null): void {
  currentUserId = userId;
}

/** Re-run when the queue changes (for the offline banner's count). */
export function onOutboxChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Keyed by person too, so two accounts on one device never merge or replace each other's changes. */
function entryKey(userId: string, taskId: string): string {
  return `${userId}:task:${taskId}`;
}

function notify(): void {
  for (const listener of listeners) listener();
}

function isSupported(): boolean {
  return typeof window !== 'undefined' && 'indexedDB' in window && 'serviceWorker' in navigator;
}

function openOutbox(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(OUTBOX_DB_NAME, OUTBOX_DB_VERSION);
    open.onupgradeneeded = () => {
      if (!open.result.objectStoreNames.contains(OUTBOX_STORE)) {
        open.result.createObjectStore(OUTBOX_STORE, { keyPath: 'key' });
      }
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await openOutbox();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, mode);
      const request = run(tx.objectStore(OUTBOX_STORE));
      tx.oncomplete = () => resolve(request ? request.result : undefined);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** True when a failed request should be queued rather than reported. */
export function canQueueOffline(): boolean {
  return isSupported() && currentUserId !== null;
}

/**
 * Keep a task change for later. Merges into a change to the same task that
 * is already waiting. Returns false if it couldn't be stored.
 */
export async function queueTaskPatch(taskId: string, patch: Record<string, unknown>): Promise<boolean> {
  const userId = currentUserId;
  if (!isSupported() || !userId) return false;
  const key = entryKey(userId, taskId);
  try {
    await withStore('readwrite', (store) => {
      const get = store.get(key) as IDBRequest<OutboxEntry | undefined>;
      get.onsuccess = () => {
        const existing = get.result;
        const entry: OutboxEntry = {
          key,
          userId,
          url: `/api/tasks/${encodeURIComponent(taskId)}`,
          method: 'PATCH',
          body: { ...existing?.body, ...patch },
          label: 'a task change',
          createdAt: existing?.createdAt ?? Date.now(),
          version: (existing?.version ?? 0) + 1,
        };
        store.put(entry);
      };
    });
    notify();
    await requestReplay();
    return true;
  } catch {
    return false;
  }
}

/**
 * A change sent directly must include any older change to the same task
 * still waiting here, or that older one could later overwrite it. Returns
 * the merged patch and a function to drop the waiting entry once sent.
 */
export async function takeWaitingTaskPatch(taskId: string, patch: Record<string, unknown>) {
  const none = { patch, settled: async () => undefined };
  if (!isSupported() || !currentUserId) return none;
  const key = entryKey(currentUserId, taskId);
  try {
    const waiting = await withStore<OutboxEntry | undefined>('readonly', (store) => store.get(key));
    if (!waiting) return none;
    return {
      patch: { ...waiting.body, ...patch },
      settled: async () => {
        await withStore('readwrite', (store) => {
          const get = store.get(key) as IDBRequest<OutboxEntry | undefined>;
          get.onsuccess = () => { if (get.result?.version === waiting.version) store.delete(key); };
        });
        notify();
      },
    };
  } catch {
    return none;
  }
}

/** How many changes by the signed-in person are waiting on this device. */
export async function countWaiting(): Promise<number> {
  if (!isSupported() || !currentUserId) return 0;
  const userId = currentUserId;
  try {
    const entries = (await withStore<OutboxEntry[]>('readonly', (store) => store.getAll())) ?? [];
    return entries.filter((entry) => entry.userId === userId).length;
  } catch {
    return 0;
  }
}

/** Forget everything waiting on this device (on sign-out, so nothing is left behind). */
export async function clearOutbox(): Promise<void> {
  if (!isSupported()) return;
  try {
    await withStore('readwrite', (store) => store.clear());
  } catch {
    // Nothing stored, or storage unavailable: nothing to clear.
  }
  notify();
}

/** Ask the worker to send waiting changes: Background Sync where available, else a message. */
export async function requestReplay(): Promise<void> {
  if (!isSupported()) return;
  const registration = await navigator.serviceWorker.getRegistration(SERVICE_WORKER_URL);
  if (!registration) return;
  const sync = (registration as ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } }).sync;
  if (sync) {
    try {
      await sync.register(OUTBOX_SYNC_TAG);
      return;
    } catch {
      // Background Sync refused (e.g. disabled): fall back to a message.
    }
  }
  if (navigator.onLine) registration.active?.postMessage({ type: SW_MESSAGES.replayOutbox });
}

/** Called when the worker reports what it sent. */
export function outboxChanged(): void {
  notify();
}
