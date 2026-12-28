import assert from 'node:assert/strict';
import test from 'node:test';
import { db } from '@/server/db/client';
import { recordVisit, usageSummary, utcDay, USAGE_TREND_DAYS } from './usage.service';

test('visits are counted per area and day, and each person once per day', async () => {
  // A fixed far-future day keeps this test's rows apart from other tests.
  const now = new Date('2099-03-04T15:00:00Z');
  const day = utcDay(now);
  const user = await db.user.create({ data: { email: `usage-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com` } });
  try {
    await recordVisit(user.id, 'project-board', now);
    await recordVisit(user.id, 'project-board', now);
    await recordVisit(user.id, 'my-tasks', now);

    const board = await db.usageDaily.findUniqueOrThrow({ where: { day_area: { day, area: 'project-board' } } });
    assert.equal(board.visits, 2);
    assert.equal(await db.activeUserDay.count({ where: { userId: user.id } }), 1);

    const summary = await usageSummary(now);
    assert.equal(summary.trend.length, USAGE_TREND_DAYS);
    assert.equal(summary.trend.at(-1)?.day, '2099-03-04');
    assert.ok(summary.activeToday >= 1);
    assert.equal(summary.areasLast30Days[0].label, 'Board');
  } finally {
    await db.usageDaily.deleteMany({ where: { day } });
    await db.user.delete({ where: { id: user.id } });
  }
});
