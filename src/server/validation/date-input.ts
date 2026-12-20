import { z } from 'zod';

/**
 * Date fields sent by the app's forms.
 *
 * Browser `<input type="date">` values are calendar dates ("2026-12-20"),
 * while some callers send full ISO timestamps. Schemas that only accepted
 * `z.iso.datetime()` rejected every date picked in a form (budgets, goals,
 * timesheets returned 400). Accept both; `new Date("2026-12-20")` parses a
 * calendar date as UTC midnight, matching how date-only values are stored.
 */
export const dateOrDateTime = z.union([z.iso.date(), z.iso.datetime()]);

/** Optional, nullable variant for fields that can be cleared. */
export const optionalDateOrDateTime = dateOrDateTime.optional().nullable();
