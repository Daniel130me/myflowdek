import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_TASK_DURATION_DAYS, quickDueOptions, scheduleForDueDate } from './quick-task';

const dates = (today: string) => Object.fromEntries(quickDueOptions(today).map((o) => [o.id, o.date]));

describe('quickDueOptions', () => {
  test('on a Tuesday: tomorrow, this Friday and next Monday', () => {
    // 2026-12-29 is a Tuesday.
    assert.deepEqual(dates('2026-12-29'), {
      today: '2026-12-29', tomorrow: '2026-12-30', friday: '2027-01-01', 'next-week': '2027-01-04',
    });
  });

  test('on a Thursday the duplicate Friday chip is dropped', () => {
    // 2026-12-31 is a Thursday: tomorrow and end of week are both Friday.
    const options = quickDueOptions('2026-12-31');
    assert.equal(options.filter((o) => o.date === '2027-01-01').length, 1);
  });

  test('on a Saturday end of week means next Friday', () => {
    // 2026-12-26 is a Saturday.
    assert.equal(dates('2026-12-26').friday, '2027-01-01');
    assert.equal(dates('2026-12-26')['next-week'], '2026-12-28');
  });

  test('on a Monday next week is a week away', () => {
    // 2026-12-28 is a Monday.
    assert.equal(dates('2026-12-28')['next-week'], '2027-01-04');
  });
});

describe('scheduleForDueDate', () => {
  test('no due date uses the default length', () => {
    assert.deepEqual(scheduleForDueDate('2026-12-29', null), { start: '2026-12-29', duration: DEFAULT_TASK_DURATION_DAYS });
  });

  test('due today is a one-day task', () => {
    assert.deepEqual(scheduleForDueDate('2026-12-29', '2026-12-29'), { start: '2026-12-29', duration: 1 });
  });

  test('due in the future spans from today', () => {
    assert.deepEqual(scheduleForDueDate('2026-12-29', '2027-01-01'), { start: '2026-12-29', duration: 4 });
  });

  test('a past due date never yields a negative duration', () => {
    assert.deepEqual(scheduleForDueDate('2026-12-29', '2026-12-20'), { start: '2026-12-20', duration: 1 });
  });
});
