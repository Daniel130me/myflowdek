import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  dueDateOffsetLabel,
  fmtDate,
  fmtRange,
  getDueDateStatus,
  offsetDays,
  TODAY,
} from './helpers';
import { localDateString } from '@/shared/utils/date-only';

describe('timezone-safe Flowdek task date helpers', () => {
  test('formats task dates from UTC-midnight API timestamps without shifting the day', () => {
    const previous = process.env.TZ;
    process.env.TZ = 'America/Los_Angeles';
    try {
      assert.equal(fmtDate('2026-11-28T00:00:00.000Z'), 'Nov 28');
      assert.equal(fmtRange('2026-11-28T00:00:00.000Z', 5), 'Nov 28 – Dec 2');
    } finally {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
  });

  test('calendar offsets and addDays cross DST without losing or duplicating a day', () => {
    const previous = process.env.TZ;
    process.env.TZ = 'America/Los_Angeles';
    try {
      assert.equal(offsetDays('2026-03-09', '2026-03-08'), 1);
      assert.equal(localDateString(addDays('2026-03-08', 1)), '2026-03-09');
    } finally {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
  });

  test('due-date status and labels compare calendar days, not timestamp milliseconds', () => {
    const today = localDateString(TODAY);
    const tomorrow = addDays(today, 1);
    const yesterday = addDays(today, -1);
    const nextWeek = addDays(today, 7);

    assert.equal(getDueDateStatus(today, 'in_progress'), 'today');
    assert.equal(getDueDateStatus(yesterday.toISOString().slice(0, 10), 'in_progress'), 'overdue');
    assert.equal(getDueDateStatus(tomorrow.toISOString().slice(0, 10), 'in_progress'), 'soon');
    assert.equal(getDueDateStatus(nextWeek.toISOString().slice(0, 10), 'in_progress'), 'normal');
    assert.equal(dueDateOffsetLabel(today, 'in_progress'), 'Due today');
    assert.equal(dueDateOffsetLabel(tomorrow.toISOString().slice(0, 10), 'in_progress'), 'Due tomorrow');
  });
});
