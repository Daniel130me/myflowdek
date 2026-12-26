import { addDateOnlyDays, differenceInDateOnlyDays } from '@/shared/utils/date-only';

/**
 * How long a task without a due date is drawn on the timeline. Shared by the
 * board's one-line quick add and the quick task form so both behave alike.
 */
export const DEFAULT_TASK_DURATION_DAYS = 3;

/** Day-of-week numbers as returned by Date#getUTCDay(). */
const FRIDAY = 5;
const MONDAY = 1;
const DAYS_PER_WEEK = 7;

export interface DueOption {
  id: 'today' | 'tomorrow' | 'friday' | 'next-week';
  label: string;
  /** YYYY-MM-DD */
  date: string;
}

/** Weekday of a YYYY-MM-DD day, read in UTC so the viewer's offset never shifts it. */
function weekday(dateOnly: string): number {
  return new Date(`${dateOnly}T00:00:00.000Z`).getUTCDay();
}

/** Days from `from` until the next given weekday; 0 when `from` already is that day. */
function daysUntil(from: string, target: number): number {
  return (target - weekday(from) + DAYS_PER_WEEK) % DAYS_PER_WEEK;
}

/**
 * The one-tap due dates offered when creating a task, relative to `today`.
 *
 * "End of week" is this Friday, or next Friday once this week's Friday has
 * passed (weekend). "Next week" is the coming Monday. Options that would
 * repeat an earlier date (Thursday's "tomorrow" is Friday) are dropped so
 * no two chips mean the same day.
 */
export function quickDueOptions(today: string): DueOption[] {
  const tomorrow = addDateOnlyDays(today, 1);
  const options: DueOption[] = [
    { id: 'today', label: 'Today', date: today },
    { id: 'tomorrow', label: 'Tomorrow', date: tomorrow },
    { id: 'friday', label: 'End of week', date: addDateOnlyDays(today, daysUntil(today, FRIDAY)) },
    // A Monday's "next week" is a week away, not today.
    { id: 'next-week', label: 'Next week', date: addDateOnlyDays(today, daysUntil(tomorrow, MONDAY) + 1) },
  ];
  const seen = new Set<string>();
  return options.filter((option) => {
    if (seen.has(option.date)) return false;
    seen.add(option.date);
    return true;
  });
}

/**
 * Start date and duration for a task due on `dueDate`, starting `today`.
 * A due date in the past (typed by hand) starts on that day instead, so the
 * duration is never negative.
 */
export function scheduleForDueDate(today: string, dueDate: string | null): { start: string; duration: number } {
  if (!dueDate) return { start: today, duration: DEFAULT_TASK_DURATION_DAYS };
  const days = differenceInDateOnlyDays(dueDate, today);
  if (!Number.isFinite(days) || days < 0) return { start: dueDate, duration: 1 };
  return { start: today, duration: days + 1 };
}
