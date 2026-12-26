/**
 * Time zones for a team spread across the world.
 *
 * The rules the whole app follows:
 *  - Deadlines (start / due dates) are CALENDAR DATES, the same for everyone:
 *    "due 9 January" is 9 January in Lagos, Tokyo and New York alike. They
 *    are stored as YYYY-MM-DD at UTC midnight and never converted.
 *  - "Today", "overdue" and "due today" are judged in the VIEWER's own zone,
 *    so a task due today is not overdue in Tokyo while Lagos is still asleep.
 *  - Moments (a comment, a status change) are real instants, shown in the
 *    viewer's local time.
 *  - Scheduled nudges (the morning check-in) go out in each person's zone.
 *
 * These helpers run in the browser and on the server (Intl only, no library).
 */

/** Used whenever a zone is missing or unknown. */
export const DEFAULT_TIME_ZONE = 'UTC';

/** Typical working hours, for the "it's late for them" hint. */
const WORKDAY_START_HOUR = 8;
const WORKDAY_END_HOUR = 19;

/** True when the runtime recognises the zone name. */
export function isValidTimeZone(timeZone: string | null | undefined): timeZone is string {
  if (!timeZone) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** The zone this browser (or server) is set to; UTC if it cannot be read. */
export function detectTimeZone(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isValidTimeZone(zone) ? zone : DEFAULT_TIME_ZONE;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

/** A safe zone to compute with. */
export function resolveTimeZone(timeZone: string | null | undefined): string {
  return isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
}

/** Today's calendar date (YYYY-MM-DD) for someone in `timeZone`. */
export function todayIn(timeZone: string | null | undefined, now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: resolveTimeZone(timeZone),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** A person's local clock, e.g. "4:10 pm", plus whether it is inside working hours. */
export function localClock(timeZone: string | null | undefined, now: Date = new Date()): { time: string; workingHours: boolean } {
  const zone = resolveTimeZone(timeZone);
  const time = new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(now).toLowerCase();
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', hourCycle: 'h23' }).format(now));
  return { time, workingHours: hour >= WORKDAY_START_HOUR && hour < WORKDAY_END_HOUR };
}

/** A readable city label for a zone: "Africa/Lagos" -> "Lagos". */
export function timeZoneCity(timeZone: string | null | undefined): string {
  const zone = resolveTimeZone(timeZone);
  const city = zone.split('/').pop() ?? zone;
  return city.replace(/_/g, ' ');
}

/** Every zone the runtime knows, for a picker. Falls back to a short list on old browsers. */
export function listTimeZones(): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: 'timeZone') => string[] };
  try {
    const zones = intl.supportedValuesOf?.('timeZone');
    if (zones && zones.length > 0) return zones.includes(DEFAULT_TIME_ZONE) ? zones : [DEFAULT_TIME_ZONE, ...zones];
  } catch {
    // fall through
  }
  return [DEFAULT_TIME_ZONE, 'Africa/Lagos', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney'];
}

/** "11:40 pm in Lagos", with "(outside working hours)" late at night or early morning. */
export function describeLocalTime(timeZone: string | null | undefined, now: Date = new Date()): string {
  const { time, workingHours } = localClock(timeZone, now);
  return `${time} in ${timeZoneCity(timeZone)}${workingHours ? '' : ' (outside working hours)'}`;
}
