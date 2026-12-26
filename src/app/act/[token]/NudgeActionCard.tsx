'use client';

import React from 'react';
import Link from 'next/link';
import { Check, X, Layers } from 'lucide-react';
import type { NudgeSummary } from '@/server/nudges/nudge-summary';
import { routes } from '@/shared/navigation/routes';
import { cn } from '@/lib/utils';

type Decision = 'approve' | 'reject';
type Outcome = { kind: 'done'; decision: Decision } | { kind: 'error'; message: string } | null;

const CARD = 'w-full max-w-[440px] rounded-2xl border border-border bg-card p-6 shadow-card-lg';
const BUTTON = 'flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl text-[15px] font-bold disabled:cursor-wait disabled:opacity-60';

function Brand() {
  return (
    <div className="mb-5 flex items-center gap-2">
      <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary"><Layers size={13} color="#FFFFFF" /></div>
      <span className="text-sm font-extrabold tracking-[-0.2px]">Swifter Manager</span>
    </div>
  );
}

/** The request and two big buttons. Shows the result in place; no page change. */
export function NudgeActionCard({ token, summary }: { token: string; summary: NudgeSummary }) {
  const [busy, setBusy] = React.useState<Decision | null>(null);
  const [outcome, setOutcome] = React.useState<Outcome>(null);

  if (summary.state === 'invalid') {
    return (
      <div className={CARD}>
        <Brand />
        <h1 className="mb-2 text-xl font-extrabold">This link no longer works</h1>
        <p className="mb-5 text-sm leading-relaxed text-muted-foreground">It may have expired, or the request was removed. You can still answer it in the app.</p>
        <Link href={routes.approvals()} className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground">Open approvals</Link>
      </div>
    );
  }

  async function decide(decision: Decision) {
    setBusy(decision);
    try {
      const response = await fetch('/api/nudges/act', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, decision }),
      });
      if (response.ok) { setOutcome({ kind: 'done', decision }); return; }
      const body = await response.json().catch(() => ({}));
      setOutcome({ kind: 'error', message: typeof body.error === 'string' ? body.error : 'That did not go through. Please try again.' });
    } catch {
      setOutcome({ kind: 'error', message: 'You seem to be offline. Please try again.' });
    } finally {
      setBusy(null);
    }
  }

  const answeredBefore = summary.state === 'answered';
  const done = outcome?.kind === 'done';

  return (
    <div className={CARD}>
      <Brand />
      <p className="mb-1 text-xs font-semibold uppercase tracking-[0.5px] text-muted-foreground">Approval · {summary.projectName}</p>
      <h1 className="mb-2 text-xl font-extrabold leading-snug">{summary.taskName}</h1>
      <p className="mb-4 text-sm text-muted-foreground">{summary.requesterName} asked for your approval.</p>
      {summary.note && (
        <blockquote className="mb-5 border-l-[3px] border-border pl-3 text-sm text-foreground">{summary.note}</blockquote>
      )}

      {done ? (
        <p role="status" className={cn('rounded-xl px-4 py-3 text-sm font-semibold', outcome.decision === 'approve' ? 'bg-green-soft text-[#166534]' : 'bg-red-soft text-red-deep')}>
          {outcome.decision === 'approve' ? 'Approved.' : 'Rejected.'} {summary.requesterName} has been told. You can close this page.
        </p>
      ) : answeredBefore ? (
        <p role="status" className="rounded-xl bg-secondary px-4 py-3 text-sm font-semibold">
          Already answered: {summary.status === 'APPROVED' ? 'approved' : 'rejected'}. Nothing more to do.
        </p>
      ) : (
        <>
          <div className="flex gap-3">
            <button type="button" disabled={busy !== null} onClick={() => void decide('reject')} className={cn(BUTTON, 'border border-border bg-card text-foreground')}>
              <X size={18} aria-hidden /> {busy === 'reject' ? 'Rejecting…' : 'Reject'}
            </button>
            <button type="button" disabled={busy !== null} onClick={() => void decide('approve')} className={cn(BUTTON, 'border-0 bg-primary text-primary-foreground')}>
              <Check size={18} aria-hidden /> {busy === 'approve' ? 'Approving…' : 'Approve'}
            </button>
          </div>
          {outcome?.kind === 'error' && <p role="alert" className="mt-3 text-sm text-red">{outcome.message}</p>}
        </>
      )}
    </div>
  );
}
