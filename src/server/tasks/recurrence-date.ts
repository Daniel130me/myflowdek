import { addDateOnlyDays, addDateOnlyMonths } from '@/shared/utils/date-only';

/**
 * Calculate the next recurrence without depending on the server's timezone.
 * UTC-midnight values represent date-only due dates; non-midnight values are
 * real timestamps and retain their time-of-day while advancing in UTC.
 */
export function computeNextRecurrenceDate(currentDate: Date, recurrence: string): Date {
  const date = new Date(currentDate);
  if (Number.isNaN(date.getTime())) return date;

  const isDateOnly =
    date.getUTCHours() === 0 &&
    date.getUTCMinutes() === 0 &&
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0;

  if (isDateOnly) {
    const dateOnly = date.toISOString().slice(0, 10);
    const nextDate = recurrence === 'daily'
      ? addDateOnlyDays(dateOnly, 1)
      : recurrence === 'weekly'
        ? addDateOnlyDays(dateOnly, 7)
        : recurrence === 'monthly'
          ? addDateOnlyMonths(dateOnly, 1)
          : dateOnly;
    return new Date(`${nextDate}T00:00:00.000Z`);
  }

  switch (recurrence) {
    case 'daily':
      date.setUTCDate(date.getUTCDate() + 1);
      break;
    case 'weekly':
      date.setUTCDate(date.getUTCDate() + 7);
      break;
    case 'monthly': {
      const originalDay = date.getUTCDate();
      date.setUTCDate(1);
      date.setUTCMonth(date.getUTCMonth() + 1);
      const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
      date.setUTCDate(Math.min(originalDay, lastDay));
      break;
    }
    default:
      break;
  }
  return date;
}
