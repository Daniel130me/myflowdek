'use client';

import { useEffect } from 'react';
import { usageAreaForPath } from '@/shared/usage/usage-areas';

/**
 * Count which areas of the app people use (see server/usage/usage.service).
 *
 * Sends at most one ping per area per UTC day from this browser: what was
 * already sent today is remembered in localStorage. Only an area key leaves
 * the browser, never the page address.
 */

const SENT_KEY = 'swifter-manager:usage-sent';

interface SentToday {
  day: string;
  areas: string[];
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function readSent(day: string): Set<string> {
  try {
    const stored = JSON.parse(window.localStorage.getItem(SENT_KEY) ?? 'null') as SentToday | null;
    return new Set(stored?.day === day && Array.isArray(stored.areas) ? stored.areas : []);
  } catch {
    return new Set();
  }
}

function rememberSent(day: string, areas: Set<string>): void {
  try {
    window.localStorage.setItem(SENT_KEY, JSON.stringify({ day, areas: [...areas] } satisfies SentToday));
  } catch {
    // Not remembering only means one extra ping later.
  }
}

export function useUsageTracking(pathname: string | null, enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const area = usageAreaForPath(pathname);
    if (!area) return;
    const day = todayUtc();
    const sent = readSent(day);
    if (sent.has(area)) return;

    fetch('/api/usage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ area }),
      keepalive: true,
    })
      .then((res) => {
        if (!res.ok) return;
        sent.add(area);
        rememberSent(day, sent);
      })
      .catch(() => { /* counted on a later visit */ });
  }, [pathname, enabled]);
}
