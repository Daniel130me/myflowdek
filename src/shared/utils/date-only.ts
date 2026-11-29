const DAY_MS = 86_400_000;
const DATE_PREFIX = /^(\d{4}-\d{2}-\d{2})(?:$|T)/;
const UTC_MIDNIGHT = /T00:00:00(?:\.000)?(?:Z|\+00:00)$/;

/** Return a local calendar date as YYYY-MM-DD without converting through UTC. */
export function localDateString(date: Date = new Date()): string {
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isValidDateOnly(value: string): boolean {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/**
 * Convert a date/date-time value to the value expected by <input type="date">.
 *
 * A bare YYYY-MM-DD value and a UTC-midnight timestamp are date-only values:
 * their stored calendar day must not shift with the viewer's timezone.
 * Other timestamps represent real instants and use their local calendar day.
 */
export function toDateInputValue(value: string | Date | null | undefined): string {
  if (value == null || value === '') return '';
  if (value instanceof Date) return localDateString(value);

  const normalized = value.trim();
  if (!normalized) return '';

  const match = DATE_PREFIX.exec(normalized);
  if (match) {
    const dateOnly = match[1];
    if (!isValidDateOnly(dateOnly)) return '';
    if (normalized === dateOnly || UTC_MIDNIGHT.test(normalized)) return dateOnly;
  }

  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? '' : localDateString(parsed);
}

/** Format a calendar date consistently, independent of the machine timezone. */
export function formatDateOnly(value: string | Date | null | undefined): string {
  const dateOnly = toDateInputValue(value);
  if (!dateOnly) return '';
  const date = new Date(`${dateOnly}T00:00:00.000Z`);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/** Format a calendar date with its year, independent of the machine timezone. */
export function formatDateOnlyWithYear(value: string | Date | null | undefined): string {
  const dateOnly = toDateInputValue(value);
  if (!dateOnly) return '';
  const date = new Date(`${dateOnly}T00:00:00.000Z`);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/** Add whole calendar days without relying on local DST or timezone offsets. */
export function addDateOnlyDays(value: string | Date, amount: number): string {
  const dateOnly = toDateInputValue(value);
  if (!dateOnly || !Number.isFinite(amount)) return '';
  const date = new Date(`${dateOnly}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + Math.trunc(amount));
  return date.toISOString().slice(0, 10);
}

/** Add calendar months, clamping to the last valid day of the target month. */
export function addDateOnlyMonths(value: string | Date, amount: number): string {
  const dateOnly = toDateInputValue(value);
  if (!dateOnly || !Number.isFinite(amount)) return '';
  const date = new Date(`${dateOnly}T00:00:00.000Z`);
  const originalDay = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + Math.trunc(amount));
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(originalDay, lastDay));
  return date.toISOString().slice(0, 10);
}

/** Difference in calendar days (later - earlier), independent of DST. */
export function differenceInDateOnlyDays(
  later: string | Date,
  earlier: string | Date,
): number {
  const laterDate = toDateInputValue(later);
  const earlierDate = toDateInputValue(earlier);
  if (!laterDate || !earlierDate) return Number.NaN;
  const laterTime = Date.parse(`${laterDate}T00:00:00.000Z`);
  const earlierTime = Date.parse(`${earlierDate}T00:00:00.000Z`);
  return (laterTime - earlierTime) / DAY_MS;
}

/**
 * Parse a calendar value for the Calendar view.
 * Date-only values (including UTC-midnight API values) are local all-day
 * entries; non-midnight timestamps remain real instants with local times.
 */
export function parseDateTimeForCalendar(value: string): Date {
  const dateOnly = toDateInputValue(value);
  if (!dateOnly) return new Date(Number.NaN);
  if (value.trim() === dateOnly || UTC_MIDNIGHT.test(value.trim())) {
    return new Date(`${dateOnly}T00:00:00`);
  }
  return new Date(value);
}
