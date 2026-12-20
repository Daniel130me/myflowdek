import assert from 'node:assert';
import test from 'node:test';
import { dateOrDateTime, optionalDateOrDateTime } from './date-input';

test('dateOrDateTime accepts calendar dates and ISO timestamps', () => {
  assert.ok(dateOrDateTime.safeParse('2026-12-20').success);
  assert.ok(dateOrDateTime.safeParse('2026-12-20T00:00:00.000Z').success);
});

test('dateOrDateTime rejects malformed values', () => {
  for (const bad of ['', '20-12-2026', '2026-13-01', 'tomorrow', 42]) {
    assert.ok(!dateOrDateTime.safeParse(bad).success, `expected ${JSON.stringify(bad)} to be rejected`);
  }
});

test('optionalDateOrDateTime allows clearing the field', () => {
  assert.ok(optionalDateOrDateTime.safeParse(null).success);
  assert.ok(optionalDateOrDateTime.safeParse(undefined).success);
});
