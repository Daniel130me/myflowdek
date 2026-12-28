import { db } from '@/server/db/client';
import { USAGE_AREA_LABELS } from '@/shared/usage/usage-areas';

/**
 * First-party usage analytics: no outside service, no cookies, no page
 * addresses. The browser pings once per area per day (it remembers what it
 * already sent), and the server keeps two counts:
 *   - visits per area per day (UsageDaily),
 *   - which people used the app on which day (ActiveUserDay), for daily,
 *     weekly and monthly active people.
 * Days are UTC calendar days.
 */

/** Days shown on the admin page's daily chart. */
export const USAGE_TREND_DAYS = 14;
const WEEK_DAYS = 7;
const MONTH_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Midnight UTC of the given moment, as stored in the DATE columns. */
export function utcDay(moment: Date): Date {
  return new Date(Date.UTC(moment.getUTCFullYear(), moment.getUTCMonth(), moment.getUTCDate()));
}

function daysAgo(today: Date, days: number): Date {
  return new Date(today.getTime() - days * DAY_MS);
}

/** Count one visit to an area by a signed-in person (two writes, one transaction). */
export async function recordVisit(userId: string, area: string, now = new Date()): Promise<void> {
  const day = utcDay(now);
  await db.$transaction([
    db.usageDaily.upsert({
      where: { day_area: { day, area } },
      create: { day, area, visits: 1 },
      update: { visits: { increment: 1 } },
    }),
    db.activeUserDay.createMany({ data: [{ userId, day }], skipDuplicates: true }),
  ]);
}

/** Everything the admin page shows, in four queries. */
export async function usageSummary(now = new Date()) {
  const today = utcDay(now);
  const trendStart = daysAgo(today, USAGE_TREND_DAYS - 1);
  const weekStart = daysAgo(today, WEEK_DAYS - 1);
  const monthStart = daysAgo(today, MONTH_DAYS - 1);

  const [dailyActive, weekly, monthly, areas] = await Promise.all([
    db.activeUserDay.groupBy({ by: ['day'], where: { day: { gte: trendStart } }, _count: { userId: true } }),
    db.activeUserDay.findMany({ where: { day: { gte: weekStart } }, distinct: ['userId'], select: { userId: true } }),
    db.activeUserDay.findMany({ where: { day: { gte: monthStart } }, distinct: ['userId'], select: { userId: true } }),
    db.usageDaily.groupBy({ by: ['area'], where: { day: { gte: monthStart } }, _sum: { visits: true } }),
  ]);

  // Every day in the window, including days with nobody, so the chart has no gaps.
  const activeByDay = new Map(dailyActive.map((row) => [row.day.toISOString().slice(0, 10), row._count.userId]));
  const trend = Array.from({ length: USAGE_TREND_DAYS }, (_, index) => {
    const day = daysAgo(today, USAGE_TREND_DAYS - 1 - index).toISOString().slice(0, 10);
    return { day, activePeople: activeByDay.get(day) ?? 0 };
  });

  const topAreas = areas
    .map((row) => ({ area: row.area, label: USAGE_AREA_LABELS[row.area] ?? row.area, visits: row._sum.visits ?? 0 }))
    .sort((a, b) => b.visits - a.visits);

  return {
    activeToday: trend[trend.length - 1].activePeople,
    activeThisWeek: weekly.length,
    activeThisMonth: monthly.length,
    trend,
    areasLast30Days: topAreas,
  };
}
