import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { isWeekend, localMoment } from './local-time';
import { isValidTimeZone } from '@/shared/time/time-zone';

// 2026-12-28 08:30 UTC is a Monday.
const NOW = new Date('2026-12-28T08:30:00.000Z');

describe('localMoment', () => {
  test('reads the hour and day in the given zone', () => {
    assert.deepEqual(localMoment('Europe/London', NOW), { date: '2026-12-28', hour: 8, weekday: 1 });
    assert.deepEqual(localMoment('America/New_York', NOW), { date: '2026-12-28', hour: 3, weekday: 1 });
  });

  test('crosses the date line correctly', () => {
    // Monday 08:30 UTC is Monday 21:30 in Auckland (UTC+13 in summer).
    assert.equal(localMoment('Pacific/Auckland', NOW).hour, 21);
    // And still Sunday evening in Honolulu.
    const honolulu = localMoment('Pacific/Honolulu', NOW);
    assert.equal(honolulu.date, '2026-12-27');
    assert.equal(honolulu.weekday, 0);
  });

  test('falls back to UTC for a missing or unknown zone', () => {
    assert.equal(localMoment(null, NOW).hour, 8);
    assert.equal(localMoment('Mars/Olympus_Mons', NOW).hour, 8);
  });
});

describe('helpers', () => {
  test('isValidTimeZone', () => {
    assert.equal(isValidTimeZone('Africa/Lagos'), true);
    assert.equal(isValidTimeZone('nope'), false);
    assert.equal(isValidTimeZone(''), false);
  });

  test('isWeekend', () => {
    assert.equal(isWeekend(localMoment('UTC', NOW)), false);
    assert.equal(isWeekend(localMoment('Pacific/Honolulu', NOW)), true);
  });
});
