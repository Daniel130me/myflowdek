'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, X, OctagonAlert, AlarmClock, Sun, CheckCircle2, Activity } from 'lucide-react';
import { toast } from 'sonner';
import type { TodaySummary } from '@/server/check-ins/today.service';
import { apiUpdateTask } from '@/lib/api-client';
import { formatDateOnly } from '@/shared/utils/date-only';
import { routes } from '@/shared/navigation/routes';
import { cn } from '@/lib/utils';
import { CheckInList, type CheckInStatus } from './CheckInList';

const SECTION = 'mb-5';
const HEADING = 'mb-2.5 flex items-center gap-2 text-sm font-bold text-foreground';
const ROW = 'flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 sm:px-4 sm:py-3';
const SMALL_BUTTON = 'flex min-h-9 cursor-pointer items-center gap-1 rounded-lg px-3 text-[13px] font-semibold disabled:opacity-50';

/**
 * The "needs you" home. A short list of decisions and problems, each with
 * the one action it needs, instead of charts to interpret. Sections with
 * nothing in them do not render at all.
 */
export function TodayView() {
  const [data, setData] = useState<TodaySummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/today', { cache: 'no-store' });
      if (!res.ok) throw new Error();
      setData(await res.json());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function answerApproval(id: string, approved: boolean) {
    setBusy(id);
    const res = await fetch(`/api/approvals/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: approved ? 'APPROVED' : 'REJECTED' }),
    }).catch(() => null);
    setBusy(null);
    if (!res?.ok) { toast.error('That did not go through. Please try again.'); return; }
    toast.success(approved ? 'Approved' : 'Rejected');
    setData((d) => d && { ...d, waitingOnYou: d.waitingOnYou.filter((a) => a.id !== id) });
  }

  async function finishTask(id: string) {
    setBusy(id);
    const res = await apiUpdateTask(id, { status: 'done', progress: 100 });
    setBusy(null);
    if (!res.ok) { toast.error('Could not mark it done. Please try again.'); return; }
    toast.success('Done');
    setData((d) => d && { ...d, yourDue: d.yourDue.filter((t) => t.id !== id) });
  }

  async function saveCheckIn(taskId: string, status: CheckInStatus, note?: string): Promise<boolean> {
    const res = await fetch('/api/check-ins', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers: [{ taskId, status, note }] }),
    }).catch(() => null);
    if (res?.ok && status === 'done') {
      setData((d) => d && { ...d, yourDue: d.yourDue.filter((t) => t.id !== taskId) });
    }
    return Boolean(res?.ok);
  }

  if (failed) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Could not load your day. <button type="button" onClick={() => void load()} className="cursor-pointer font-semibold text-primary">Try again</button>
      </div>
    );
  }
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Loading your day…</div>;

  const unansweredCheckIn = data.checkIn.tasks.length > 0 && data.checkIn.tasks.some((t) => !t.answer);
  const nothing = data.waitingOnYou.length + data.blocked.length + data.slipping.length + data.yourDue.length === 0 && !unansweredCheckIn;

  return (
    // No side/top padding here: the product layout's <main> already pads every
    // page (px-3 on phones, px-8 on desktop). Adding more doubled the margins.
    <div className="mx-auto w-full max-w-3xl pb-6">
      <h1 className="mb-1 text-2xl font-extrabold tracking-[-0.3px] text-foreground">Today</h1>
      <p className="mb-5 text-sm text-muted-foreground">{formatDateOnly(data.today)} · what needs you, and nothing else.</p>

      {nothing && (
        <div className="mb-6 rounded-2xl border border-border bg-card p-6 text-center">
          <CheckCircle2 size={28} className="mx-auto mb-2 text-green" aria-hidden />
          <div className="text-base font-bold text-foreground">Nothing needs you right now</div>
          <div className="text-sm text-muted-foreground">No approvals, no blockers, nothing overdue.</div>
        </div>
      )}

      {data.waitingOnYou.length > 0 && (
        <section className={SECTION}>
          <h2 className={HEADING}><CheckCircle2 size={16} className="text-primary" aria-hidden /> Waiting on you ({data.waitingOnYou.length})</h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {data.waitingOnYou.map((a) => (
              <li key={a.id} className={ROW}>
                <div className="min-w-0 flex-1">
                  <Link href={routes.task(a.projectId, a.taskId)} className="block truncate text-sm font-semibold text-foreground">{a.taskName}</Link>
                  <div className="text-xs text-muted-foreground">{a.requester} asked for approval · {a.projectName}</div>
                  {a.note && <div className="mt-1 text-xs text-foreground">&ldquo;{a.note}&rdquo;</div>}
                </div>
                <button type="button" disabled={busy === a.id} onClick={() => void answerApproval(a.id, false)} className={cn(SMALL_BUTTON, 'border border-border bg-card text-foreground')}><X size={14} aria-hidden /> Reject</button>
                <button type="button" disabled={busy === a.id} onClick={() => void answerApproval(a.id, true)} className={cn(SMALL_BUTTON, 'bg-primary text-primary-foreground')}><Check size={14} aria-hidden /> Approve</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.blocked.length > 0 && (
        <section className={SECTION}>
          <h2 className={HEADING}><OctagonAlert size={16} className="text-red" aria-hidden /> Blocked ({data.blocked.length})</h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {data.blocked.map((b) => (
              <li key={b.taskId} className={ROW}>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-foreground">{b.taskName}</div>
                  <div className="text-xs text-muted-foreground">{b.who} is blocked{b.since ? ` since ${formatDateOnly(b.since)}` : ''} · {b.projectName}</div>
                  {b.note && <div className="mt-1 text-xs text-foreground">&ldquo;{b.note}&rdquo;</div>}
                </div>
                <Link href={routes.task(b.projectId, b.taskId)} className={cn(SMALL_BUTTON, 'border border-border bg-card text-foreground')}>Open</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.slipping.length > 0 && (
        <section className={SECTION}>
          <h2 className={HEADING}><AlarmClock size={16} className="text-primary" aria-hidden /> Slipping ({data.slipping.length})</h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {data.slipping.map((t) => (
              <li key={t.id} className={ROW}>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-foreground">{t.name}</div>
                  <div className="text-xs text-muted-foreground">Was due {t.dueDate ? formatDateOnly(t.dueDate) : ''} · {t.assignee ?? 'No one assigned'} · {t.projectName}</div>
                </div>
                <Link href={routes.task(t.projectId, t.id)} className={cn(SMALL_BUTTON, 'border border-border bg-card text-foreground')}>Open</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.checkIn.tasks.length > 0 && (
        <section className={SECTION}>
          <h2 className={HEADING}><Sun size={16} className="text-primary" aria-hidden /> Your check-in</h2>
          <CheckInList tasks={data.checkIn.tasks} onAnswer={saveCheckIn} />
        </section>
      )}

      {data.yourDue.length > 0 && (
        <section className={SECTION}>
          <h2 className={HEADING}><AlarmClock size={16} className="text-muted-foreground" aria-hidden /> Due today or overdue ({data.yourDue.length})</h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {data.yourDue.map((t) => (
              <li key={t.id} className={ROW}>
                <div className="min-w-0 flex-1">
                  <Link href={routes.task(t.projectId, t.id)} className="block truncate text-sm font-semibold text-foreground">{t.name}</Link>
                  <div className={cn('text-xs', t.overdue ? 'text-red' : 'text-muted-foreground')}>
                    {t.overdue ? `Overdue since ${t.dueDate ? formatDateOnly(t.dueDate) : ''}` : 'Due today'} · {t.projectName}
                  </div>
                </div>
                <button type="button" disabled={busy === t.id} onClick={() => void finishTask(t.id)} className={cn(SMALL_BUTTON, 'bg-primary text-primary-foreground')}><Check size={14} aria-hidden /> Done</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.pulse.length > 0 && (
        <section className={SECTION}>
          <h2 className={HEADING}><Activity size={16} className="text-muted-foreground" aria-hidden /> Team pulse today</h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {data.pulse.map((p) => (
              <li key={p.projectId} className={ROW}>
                <Link href={routes.projectOverview(p.projectId)} className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{p.projectName}</Link>
                <span className="text-xs text-muted-foreground">
                  {p.onTrack} on track · {p.blocked} blocked · {p.done} done
                  {p.notYetAnswered > 0 ? ` · ${p.notYetAnswered} of ${p.people} yet to check in` : ' · everyone checked in'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
