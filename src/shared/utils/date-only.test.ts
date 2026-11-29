import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDateOnlyDays,
  addDateOnlyMonths,
  differenceInDateOnlyDays,
  formatDateOnly,
  formatDateOnlyWithYear,
  localDateString,
  parseDateTimeForCalendar,
  toDateInputValue,
} from './date-only';

function withTimezone<T>(timezone: string, run: () => T): T {
  const previous = process.env.TZ;
  process.env.TZ = timezone;
  try {
    return run();
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
}

describe('timezone-safe calendar date utilities', () => {
  test('date-only API values stay on their stored day in negative and positive offsets', () => {
    withTimezone('America/Los_Angeles', () => {
      assert.equal(toDateInputValue('2026-11-28T00:00:00.000Z'), '2026-11-28');
      assert.equal(formatDateOnly('2026-11-28T00:00:00.000Z'), 'Nov 28');
      assert.equal(formatDateOnlyWithYear('2026-11-28T00:00:00.000Z'), 'Nov 28, 2026');
    });

    withTimezone('Pacific/Kiritimati', () => {
      assert.equal(toDateInputValue('2026-11-28T00:00:00.000Z'), '2026-11-28');
      assert.equal(formatDateOnly('2026-11-28T00:00:00.000Z'), 'Nov 28');
    });
  });

  test('real timestamps use the viewer local calendar day', () => {
    withTimezone('America/Los_Angeles', () => {
      assert.equal(toDateInputValue('2026-11-29T07:00:00.000Z'), '2026-11-28');
      const parsed = parseDateTimeForCalendar('2026-11-29T07:00:00.000Z');
      assert.equal(localDateString(parsed), '2026-11-28');
      assert.equal(parsed.getHours(), 23);
    });
  });

  test('date-only calendar entries are parsed as local all-day dates', () => {
    withTimezone('America/Los_Angeles', () => {
      const parsed = parseDateTimeForCalendar('2026-11-28T00:00:00.000Z');
      assert.equal(localDateString(parsed), '2026-11-28');
      assert.equal(parsed.getHours(), 0);
    });
  });

  test('calendar arithmetic is stable across daylight-saving transitions', () => {
    withTimezone('America/Los_Angeles', () => {
      assert.equal(addDateOnlyDays('2026-03-08', 1), '2026-03-09');
      assert.equal(differenceInDateOnlyDays('2026-03-09', '2026-03-08'), 1);
      assert.equal(addDateOnlyDays('2026-11-01', 1), '2026-11-02');
    });
  });

  test('month arithmetic clamps month ends without timezone drift', () => {
    withTimezone('America/Los_Angeles', () => {
      assert.equal(addDateOnlyMonths('2026-01-31', 1), '2026-02-28');
      assert.equal(addDateOnlyMonths('2026-01-31', 2), '2026-03-31');
    });
  });

  test('local today uses local calendar fields rather than the UTC ISO day', () => {
    withTimezone('America/Los_Angeles', () => {
      const shortlyAfterLocalMidnight = new Date(2026, 10, 29, 0, 30);
      assert.equal(localDateString(shortlyAfterLocalMidnight), '2026-11-29');
    });
  });

  test('invalid values do not produce a misleading date', () => {
    assert.equal(toDateInputValue('not-a-date'), '');
    assert.equal(formatDateOnly('2026-02-30'), '');
    assert.equal(addDateOnlyDays('not-a-date', 1), '');
    assert.equal(Number.isNaN(differenceInDateOnlyDays('not-a-date', '2026-01-01')), true);
  });
});
