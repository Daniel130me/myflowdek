'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { History } from 'lucide-react';
import { fetchJson } from '@/lib/fetch-json';
import { formatDateTime } from '@/shared/utils/format';
import { routes } from '@/shared/navigation/routes';
import { SettingsSection } from '@/features/core/components/settings/SettingsSection';

interface ActivityItem {
  id: string;
  at: string;
  actor: { id: string; name: string } | null;
  summary: string;
  project: { id: string; name: string } | null;
  task: { id: string; name: string } | null;
}

interface ActivityPage { items: ActivityItem[]; nextBefore: string | null }

/**
 * Settings → Activity log (owners and admins): members joining, leaving and
 * changing role, plus task changes across every project, newest first.
 */
export function WorkspaceActivityLog({ workspaceId }: { workspaceId: string }) {
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (before: string | null) => {
    setLoading(true);
    const query = before ? `?before=${encodeURIComponent(before)}` : '';
    const res = await fetchJson<ActivityPage>(`/api/workspaces/${encodeURIComponent(workspaceId)}/activity${query}`);
    setLoading(false);
    if (!res.ok) { setError(res.error); return; }
    setError(null);
    // `before` is inclusive on the server, so the boundary item can repeat; keep each item once.
    setItems((current) => {
      const merged = before && current ? [...current, ...res.data.items] : res.data.items;
      return merged.filter((item, index) => merged.findIndex((other) => other.id === item.id) === index);
    });
    setNextBefore(res.data.nextBefore);
  }, [workspaceId]);

  useEffect(() => { setItems(null); void load(null); }, [load]);

  return (
    <SettingsSection title="Activity log" icon={History}>
      <p className="mb-3 text-[13px] text-muted-foreground">Who changed what in this workspace. Only owners and admins see this.</p>
      {error && <p role="alert" className="text-[13px] text-red">{error}</p>}
      {items === null && !error && <p className="text-[13px] text-muted-foreground">Loading…</p>}
      {items?.length === 0 && <p className="text-[13px] text-muted-foreground">Nothing yet.</p>}
      {items && items.length > 0 && (
        <ul className="m-0 list-none p-0">
          {items.map((item) => (
            <li key={item.id} className="border-b border-line-soft py-2.5 text-[13px] text-foreground last:border-b-0">
              <span className="font-semibold">{item.actor?.name ?? 'Someone'}</span> {item.summary}
              {item.task && item.project && (
                <> · <Link href={routes.task(item.project.id, item.task.id)} className="text-primary">{item.task.name}</Link></>
              )}
              <div className="mt-0.5 text-xs text-muted-foreground">
                {formatDateTime(item.at)}{item.project ? ` · ${item.project.name}` : ''}
              </div>
            </li>
          ))}
        </ul>
      )}
      {nextBefore && (
        <button type="button" onClick={() => void load(nextBefore)} disabled={loading} className="mt-3 min-h-10 cursor-pointer rounded-lg border border-border bg-card px-3 py-2 text-[13px] font-semibold text-foreground hover:bg-muted disabled:opacity-60">
          {loading ? 'Loading…' : 'Show older'}
        </button>
      )}
    </SettingsSection>
  );
}
