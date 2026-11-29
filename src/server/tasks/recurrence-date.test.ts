import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { computeNextRecurrenceDate } from './recurrence-date';

describe('task recurrence date calculations', () => {
  test('date-only daily and weekly recurrences advance calendar dates', () => {
    assert.equal(
      computeNextRecurrenceDate(new Date('2026-11-28T00:00:00.000Z'), 'daily').toISOString(),
      '2026-11-29T00:00:00.000Z',
    );
    assert.equal(
      computeNextRecurrenceDate(new Date('2026-11-28T00:00:00.000Z'), 'weekly').toISOString(),
      '2026-12-05T00:00:00.000Z',
    );
  });

  test('date-only monthly recurrences clamp at the target month end', () => {
    assert.equal(
      computeNextRecurrenceDate(new Date('2026-01-31T00:00:00.000Z'), 'monthly').toISOString(),
      '2026-02-28T00:00:00.000Z',
    );
  });

  test('timed recurrences preserve their UTC time while clamping month ends', () => {
    assert.equal(
      computeNextRecurrenceDate(new Date('2026-01-31T15:45:00.000Z'), 'monthly').toISOString(),
      '2026-02-28T15:45:00.000Z',
    );
    assert.equal(
      computeNextRecurrenceDate(new Date('2026-03-08T15:45:00.000Z'), 'daily').toISOString(),
      '2026-03-09T15:45:00.000Z',
    );
  });

  test('unknown recurrence leaves the original date unchanged', () => {
    assert.equal(
      computeNextRecurrenceDate(new Date('2026-11-28T00:00:00.000Z'), 'unknown').toISOString(),
      '2026-11-28T00:00:00.000Z',
    );
  });
});
