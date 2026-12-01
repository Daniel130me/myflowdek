import assert from 'node:assert/strict';
import test from 'node:test';
import { rateLimit, recordAuthFailure, authBackoffWindowMs, pruneExpiredRateLimits } from './rate-limit';

test('cleanup removes expired buckets and failure streaks but preserves active limits', () => {
  const originalNow = Date.now;
  let now = originalNow();
  Date.now = () => now;
  try {
    const config = { maxRequests: 1, windowMs: 60_000 };
    rateLimit('cleanup:expired', config);
    for (let i = 0; i < 5; i++) recordAuthFailure('cleanup:old-failure', 60_000);
    now += 15 * 60_000 - 1;
    rateLimit('cleanup:active', config);
    for (let i = 0; i < 5; i++) recordAuthFailure('cleanup:active-failure', 60_000);
    now += 1;
    const removed = pruneExpiredRateLimits(now);
    assert.ok(removed.failures >= 1);
    assert.equal(authBackoffWindowMs('cleanup:old-failure', 60_000), 60_000);
    assert.equal(authBackoffWindowMs('cleanup:active-failure', 60_000), 120_000);
    assert.equal(rateLimit('cleanup:active', config).allowed, false);
    assert.equal(rateLimit('cleanup:expired', config).allowed, true);
    now += 60_000;
    assert.ok(pruneExpiredRateLimits(now).buckets >= 2);
  } finally {
    Date.now = originalNow;
  }
});
