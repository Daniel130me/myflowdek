'use client';

import { useCallback, useEffect, useState } from 'react';
import { Bug } from 'lucide-react';
import { readApiMessage } from '@/features/talent/types';
import { formatDateTime } from '@/shared/utils/format';
import { cn } from '@/lib/utils';

/** One grouped error as GET /api/admin/errors returns it. */
interface ErrorReportView {
  id: string;
  source: 'CLIENT' | 'SERVER';
  message: string;
  stack: string | null;
  path: string | null;
  occurrences: number;
  firstSeenAt: string;
  lastSeenAt: string;
}

type Tab = 'open' | 'resolved';

/**
 * Errors seen in browsers and on the server, grouped so each bug is one row
 * with a count. "Mark fixed" files it; if it happens again it reopens on its
 * own and a new alert email goes out.
 */
export function ErrorReportsPanel({ cardClassName }: { cardClassName: string }) {
  const [tab, setTab] = useState<Tab>('open');
  const [reports, setReports] = useState<ErrorReportView[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async (state: Tab) => {
    setReports(null);
    const res = await fetch(`/api/admin/errors?state=${state}`);
    if (res.ok) setReports((await res.json()).reports);
    else setError(await readApiMessage(res));
  }, []);

  useEffect(() => { void load(tab); }, [load, tab]);

  const setResolved = async (id: string, resolved: boolean) => {
    setBusyId(id);
    setError('');
    try {
      const res = await fetch(`/api/admin/errors/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resolved }),
      });
      if (!res.ok) throw new Error(await readApiMessage(res));
      setReports((current) => current?.filter((report) => report.id !== id) ?? null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'That did not save.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className={cardClassName}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold"><Bug size={16} /> Errors</h2>
        <div role="tablist" aria-label="Error status" className="flex gap-1">
          {(['open', 'resolved'] as const).map((state) => (
            <button
              key={state}
              role="tab"
              aria-selected={tab === state}
              onClick={() => setTab(state)}
              className={cn('min-h-9 cursor-pointer rounded-btn border px-3 text-[12px] font-semibold', tab === state ? 'border-primary bg-accent text-accent-dark' : 'border-border bg-card text-foreground')}
            >
              {state === 'open' ? 'Open' : 'Fixed'}
            </button>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="mb-2 text-[13px] text-red">{error}</p>}

      {reports === null ? (
        <p className="text-[13px] text-ink-faint">Loading…</p>
      ) : reports.length === 0 ? (
        <p className="text-[13px] text-ink-faint">{tab === 'open' ? 'No open errors.' : 'Nothing marked fixed yet.'}</p>
      ) : (
        <ul className="m-0 max-h-[420px] list-none space-y-3 overflow-y-auto p-0">
          {reports.map((report) => (
            <li key={report.id} className="rounded-lg border border-line-soft p-3">
              <div className="mb-1 flex flex-wrap items-center gap-2 text-[12px]">
                <span className="rounded-md bg-muted px-2 py-0.5 font-semibold text-muted-foreground">{report.source === 'CLIENT' ? 'Browser' : 'Server'}</span>
                <span className="font-semibold text-foreground">{report.occurrences} {report.occurrences === 1 ? 'time' : 'times'}</span>
                <span className="text-ink-faint">last {formatDateTime(new Date(report.lastSeenAt))}</span>
                {report.path && <span className="text-ink-faint">on {report.path}</span>}
              </div>
              <p className="mb-1.5 break-words font-mono text-[12px] text-foreground">{report.message}</p>
              {report.stack && (
                <details className="mb-2">
                  <summary className="cursor-pointer text-[12px] text-ink-faint">Details</summary>
                  <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded bg-muted p-2 text-[11px]">{report.stack}</pre>
                </details>
              )}
              <button
                type="button"
                disabled={busyId === report.id}
                onClick={() => setResolved(report.id, tab === 'open')}
                className="cursor-pointer border-0 bg-transparent p-0 text-[12px] font-semibold text-primary underline disabled:opacity-50"
              >
                {tab === 'open' ? 'Mark fixed' : 'Reopen'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
