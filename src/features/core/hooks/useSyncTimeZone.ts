'use client';

import { useEffect } from 'react';
import { detectTimeZone } from '@/shared/time/time-zone';

/** Remembers the last zone reported from this browser, so it is sent only when it changes. */
const REPORTED_ZONE_KEY = 'swifter-manager:reported-time-zone';

function readReported(): string | null {
  try { return window.localStorage.getItem(REPORTED_ZONE_KEY); } catch { return null; }
}

function rememberReported(zone: string): void {
  try { window.localStorage.setItem(REPORTED_ZONE_KEY, zone); } catch { /* not remembering only means one extra request */ }
}

/**
 * Tell the server which time zone this person is in, so their "today",
 * "overdue" and 9am check-in follow their own clock. Runs once per load and
 * sends nothing unless the zone changed (e.g. they travelled). A zone the
 * person picked by hand in Settings is never overwritten (server rule).
 */
export function useSyncTimeZone(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const zone = detectTimeZone();
    if (readReported() === zone) return;
    const controller = new AbortController();
    fetch('/api/users/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ timezone: zone, timezoneSource: 'auto' }),
      signal: controller.signal,
    })
      .then((res) => { if (res.ok) rememberReported(zone); })
      .catch(() => { /* retried on the next load */ });
    return () => controller.abort();
  }, [enabled]);
}
