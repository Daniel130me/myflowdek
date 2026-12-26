import { resolveTimeZone } from '@/shared/time/time-zone';

/**
 * Calendar facts in a person's own time zone, computed with the platform's
 * Intl data (no time-zone library needed). An unknown or missing zone falls
 * back to UTC, so a bad value can delay a nudge but never crash a run.
 */

export interface LocalMoment {
  /** YYYY-MM-DD in that zone. */
  date: string;
  /** 0–23 in that zone. */
  hour: number;
  /** 0 = Sunday … 6 = Saturday, in that zone. */
  weekday: number;
}

const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** What day and hour it is for someone in `timeZone` at `now`. */
export function localMoment(timeZone: string | null | undefined, now: Date = new Date()): LocalMoment {
  const zone = resolveTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
    weekday: 'short',
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    hour: Number(get('hour')),
    weekday: WEEKDAY_INDEX[get('weekday')] ?? 0,
  };
}

/** Saturday or Sunday — no check-ins are sent on these days. */
export function isWeekend(moment: LocalMoment): boolean {
  return moment.weekday === 0 || moment.weekday === 6;
}
