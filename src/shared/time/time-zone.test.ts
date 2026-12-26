import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidTimeZone, localClock, resolveTimeZone, timeZoneCity, todayIn } from './time-zone';

// 23:30 UTC on Wednesday 6 Jan 2027.
const NOW = new Date('2027-01-06T23:30:00.000Z');

describe('time-zone helpers', () => {
  test('today differs by zone around midnight UTC', () => {
    assert.equal(todayIn('UTC', NOW), '2027-01-06');
    assert.equal(todayIn('Africa/Lagos', NOW), '2027-01-07'); // UTC+1
    assert.equal(todayIn('Asia/Tokyo', NOW), '2027-01-07'); // UTC+9
    assert.equal(todayIn('America/New_York', NOW), '2027-01-06'); // UTC-5
  });

  test('unknown zones fall back to UTC', () => {
    assert.equal(resolveTimeZone('Not/AZone'), 'UTC');
    assert.equal(todayIn(null, NOW), '2027-01-06');
    assert.equal(isValidTimeZone(''), false);
  });

  test('local clock and working hours', () => {
    assert.deepEqual(localClock('Asia/Tokyo', NOW), { time: '8:30 am', workingHours: true });
    assert.equal(localClock('Africa/Lagos', NOW).workingHours, false); // 00:30
  });

  test('city label', () => {
    assert.equal(timeZoneCity('America/Los_Angeles'), 'Los Angeles');
    assert.equal(timeZoneCity(null), 'UTC');
  });
});
