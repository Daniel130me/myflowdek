'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Scale } from 'lucide-react';
import { useConfirmDialog } from '@/features/core/components/ui';
import { readApiMessage } from '@/features/talent/types';
import { formatDateTime, formatMoney } from '@/shared/utils/format';

/** One open dispute as GET /api/admin/disputes returns it. */
interface OpenDispute {
  id: string;
  title: string;
  currency: string;
  disputedAt: string | null;
  disputeReason: string | null;
  heldAmount: number;
  link: string;
  client: { name: string | null; email: string };
  professional: { name: string | null; email: string };
}

type Outcome = 'PAY_PROFESSIONAL' | 'REFUND_CLIENT' | 'RESUME';

/** Button text and the confirmation shown before each decision. */
const OUTCOMES: Record<Outcome, { label: string; title: string; description: string }> = {
  PAY_PROFESSIONAL: {
    label: 'Pay freelancer',
    title: 'Pay the freelancer?',
    description: "All money held on this contract goes to the freelancer's bank and the contract is marked complete. This can't be undone.",
  },
  REFUND_CLIENT: {
    label: 'Refund client',
    title: 'Refund the client?',
    description: "All money held on this contract goes back to the client and the contract is cancelled. This can't be undone.",
  },
  RESUME: {
    label: 'Resume contract',
    title: 'Resume the contract?',
    description: 'Nothing moves. The money stays held and the contract goes back to active.',
  },
};

/** Shortest note the server accepts (resolveDisputeSchema). */
const MIN_NOTE_LENGTH = 5;

/**
 * Admin view of Talent contracts in dispute. Each decision moves every
 * held payment on the contract; both sides are told the outcome.
 */
export function DisputesPanel({ cardClassName }: { cardClassName: string }) {
  const confirmDialog = useConfirmDialog();
  const [disputes, setDisputes] = useState<OpenDispute[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/disputes');
    if (res.ok) setDisputes((await res.json()).disputes);
    else setMessage({ tone: 'error', text: await readApiMessage(res) });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (dispute: OpenDispute, outcome: Outcome) => {
    const note = (notes[dispute.id] ?? '').trim();
    if (note.length < MIN_NOTE_LENGTH) {
      setMessage({ tone: 'error', text: 'Add a short note on the decision first. Both sides can see it.' });
      return;
    }
    const copy = OUTCOMES[outcome];
    if (!(await confirmDialog({ title: copy.title, description: copy.description, confirmLabel: copy.label }))) return;

    setBusyId(dispute.id);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/disputes/${encodeURIComponent(dispute.id)}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ outcome, note }),
      });
      if (!res.ok) throw new Error(await readApiMessage(res));
      setMessage({ tone: 'success', text: `"${dispute.title}" is decided. Both sides have been told.` });
      await load();
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'The decision did not go through.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className={cardClassName}>
      <h2 className="mb-1 flex items-center gap-2 text-base font-bold">
        <Scale size={16} /> Talent disputes
      </h2>
      <p className="mb-4 text-[12px] text-ink-faint">
        Money held in escrow stays put until you decide. Your note is shown to both sides.
      </p>

      {message && (
        <p role="status" className={message.tone === 'error' ? 'mb-3 text-[13px] text-red' : 'mb-3 text-[13px] text-green'}>
          {message.text}
        </p>
      )}

      {disputes === null ? (
        <p className="text-[13px] text-ink-faint">Loading disputes…</p>
      ) : disputes.length === 0 ? (
        <p className="text-[13px] text-ink-faint">No open disputes.</p>
      ) : (
        <div className="space-y-4">
          {disputes.map((dispute) => (
            <div key={dispute.id} className="rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Link href={dispute.link} className="text-[14px] font-semibold text-foreground hover:underline">
                  {dispute.title}
                </Link>
                <span className="text-[13px] font-bold">{formatMoney(dispute.heldAmount, dispute.currency)} held</span>
              </div>
              <div className="mt-1 text-[12px] text-ink-faint">
                Client: {dispute.client.name ?? dispute.client.email} · Freelancer: {dispute.professional.name ?? dispute.professional.email}
                {dispute.disputedAt && <> · Opened {formatDateTime(new Date(dispute.disputedAt))}</>}
              </div>
              {dispute.disputeReason && (
                <p className="mt-2 text-[13px] text-muted-foreground">“{dispute.disputeReason}”</p>
              )}
              <label className="mt-3 block text-[12px] font-semibold" htmlFor={`dispute-note-${dispute.id}`}>
                Decision note
              </label>
              <textarea
                id={`dispute-note-${dispute.id}`}
                className="mt-1 w-full rounded-md border border-border bg-background p-2 text-[13px]"
                rows={2}
                maxLength={1000}
                value={notes[dispute.id] ?? ''}
                onChange={(event) => setNotes((current) => ({ ...current, [dispute.id]: event.target.value }))}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                {(Object.keys(OUTCOMES) as Outcome[]).map((outcome) => (
                  <button
                    key={outcome}
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => decide(dispute, outcome)}
                    className="rounded-btn border border-border px-3 py-1.5 text-[13px] font-semibold hover:bg-muted disabled:opacity-50"
                  >
                    {OUTCOMES[outcome].label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
