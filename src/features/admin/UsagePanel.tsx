'use client';

import { useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { readApiMessage } from '@/features/talent/types';

/** GET /api/admin/usage. */
interface UsageSummary {
  activeToday: number;
  activeThisWeek: number;
  activeThisMonth: number;
  trend: Array<{ day: string; activePeople: number }>;
  areasLast30Days: Array<{ area: string; label: string; visits: number }>;
}

/** Areas listed under "Most used". */
const TOP_AREA_COUNT = 10;

/**
 * Who uses the app and which parts, from Swifter Manager's own counts (no
 * outside analytics). Days are UTC. A visit is one person opening an area
 * on a day, so refreshing a page doesn't inflate it.
 */
export function UsagePanel({ cardClassName }: { cardClassName: string }) {
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      const res = await fetch('/api/admin/usage');
      if (res.ok) setSummary(await res.json());
      else setError(await readApiMessage(res));
    })();
  }, []);

  const peak = Math.max(1, ...(summary?.trend.map((point) => point.activePeople) ?? [1]));
  const topVisits = Math.max(1, summary?.areasLast30Days[0]?.visits ?? 1);

  return (
    <div className={cardClassName}>
      <h2 className="mb-3 flex items-center gap-2 text-base font-bold"><BarChart3 size={16} /> Usage</h2>
      {error && <p role="alert" className="text-[13px] text-red">{error}</p>}
      {!summary && !error && <p className="text-[13px] text-ink-faint">Loading…</p>}
      {summary && (
        <>
          <div className="mb-5 grid grid-cols-3 gap-3">
            {[
              { label: 'Active today', value: summary.activeToday },
              { label: 'Last 7 days', value: summary.activeThisWeek },
              { label: 'Last 30 days', value: summary.activeThisMonth },
            ].map((stat) => (
              <div key={stat.label}>
                <div className="text-[11px] font-semibold text-ink-faint">{stat.label}</div>
                <div className="text-2xl font-extrabold">{stat.value}</div>
                <div className="text-[11px] text-ink-faint">people</div>
              </div>
            ))}
          </div>

          <h3 className="mb-2 text-[12px] font-semibold text-ink-faint">People active per day</h3>
          <div className="mb-5 flex h-24 items-end gap-1" role="img" aria-label={`People active per day, last ${summary.trend.length} days`}>
            {summary.trend.map((point) => (
              <div
                key={point.day}
                title={`${point.day}: ${point.activePeople}`}
                // dynamic: bar height is data.
                style={{ height: `${Math.max(2, (point.activePeople / peak) * 100)}%` }}
                className="flex-1 rounded-t bg-primary/70"
              />
            ))}
          </div>

          <h3 className="mb-2 text-[12px] font-semibold text-ink-faint">Most used, last 30 days (visits)</h3>
          {summary.areasLast30Days.length === 0 ? (
            <p className="text-[13px] text-ink-faint">No visits counted yet.</p>
          ) : (
            <ul className="m-0 list-none space-y-1.5 p-0">
              {summary.areasLast30Days.slice(0, TOP_AREA_COUNT).map((row) => (
                <li key={row.area} className="flex items-center gap-2 text-[13px]">
                  <span className="w-40 shrink-0 truncate">{row.label}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded bg-muted">
                    <span
                      // dynamic: bar width is data.
                      style={{ width: `${(row.visits / topVisits) * 100}%` }}
                      className="block h-full rounded bg-primary/70"
                    />
                  </span>
                  <span className="w-10 text-right font-semibold">{row.visits}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
