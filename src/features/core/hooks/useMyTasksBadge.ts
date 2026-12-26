'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { onTaskMutation } from '@/lib/api-client';

/**
 * Task writes arrive in bursts (bulk create, CSV import, duplicate with
 * subtasks). Wait this long after the last one so a burst costs a single
 * count request instead of one per task.
 */
const MUTATION_REFRESH_DELAY_MS = 400;

/**
 * Server-driven "open tasks assigned to me" count for the My Tasks
 * sidebar badge (audit Low: My Tasks badge).
 *
 * The old badge counted `state.tasksByProject[currentProjectId]` — the
 * project-scoped client store. On workspace-level pages (dashboard,
 * settings, portfolio) that store is empty, so the badge vanished
 * exactly when the user navigated away from a project, and it compared
 * against the legacy client user id instead of the session.
 * GET /api/tasks/my is the same canonical source the My Tasks page
 * renders from, so the badge now agrees with what the page shows.
 *
 * One fetch is shared across every consumer (mini external store via
 * useSyncExternalStore), refetched after any successful task write in
 * this tab (via the api-client's `onTaskMutation`) and on window focus for
 * changes made in other tabs.
 */

interface BadgeStore {
  /** null = never fetched (badge hidden), number = last known count. */
  count: number | null;
  inflight: Promise<void> | null;
  subscribers: Set<() => void>;
}

const store: BadgeStore = { count: null, inflight: null, subscribers: new Set() };

function emit(): void {
  for (const fn of store.subscribers) fn();
}

export function fetchMyTasksBadge(force = false): Promise<void> | undefined {
  if (typeof window === 'undefined') return undefined;
  if (store.inflight) return store.inflight;
  if (!force && store.count !== null) return undefined;
  store.inflight = (async () => {
    try {
      const res = await fetch('/api/tasks/my?count=open', { cache: 'no-store' });
      if (!res.ok) throw new Error(`badge fetch failed: ${res.status}`);
      const data = await res.json();
      if (typeof data.count !== 'number') throw new Error('Invalid task count');
      store.count = data.count;
    } catch {
      // Keep the previous count (or null = hidden). A transient failure
      // should never make the badge lie; the next focus refetches.
    } finally {
      store.inflight = null;
      emit();
    }
  })();
  return store.inflight;
}

/** Drop the cached count and refetch — call after task mutations. */
export function invalidateMyTasksBadge(): void {
  store.count = null;
  emit();
  void fetchMyTasksBadge(true);
}

// One api-client listener for the whole app, attached while at least one
// badge is mounted. The previous count stays visible until the refetch
// lands, so the badge never blinks to nothing mid-update.
let stopListening: (() => void) | null = null;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleRefresh(): void {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    void fetchMyTasksBadge(true);
  }, MUTATION_REFRESH_DELAY_MS);
}

function subscribe(cb: () => void): () => void {
  store.subscribers.add(cb);
  if (!stopListening) stopListening = onTaskMutation(scheduleRefresh);
  void fetchMyTasksBadge();
  return () => {
    store.subscribers.delete(cb);
    if (store.subscribers.size === 0 && stopListening) {
      stopListening();
      stopListening = null;
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = null;
    }
  };
}

export function useMyTasksBadge(): number {
  const count = useSyncExternalStore(
    subscribe,
    () => store.count ?? 0,
    () => 0,
  );

  // Self-heal: tab focus means state may have changed elsewhere.
  useEffect(() => {
    const onFocus = () => {
      void fetchMyTasksBadge(true);
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  return count;
}
