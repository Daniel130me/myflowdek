'use client';

import React, { useState } from 'react';
import { Check, OctagonAlert, CircleCheckBig } from 'lucide-react';
import { formatDateOnly } from '@/shared/utils/date-only';
import { cn } from '@/lib/utils';

export type CheckInStatus = 'on_track' | 'blocked' | 'done';

export interface CheckInTask {
  id: string;
  name: string;
  projectName: string;
  /** YYYY-MM-DD calendar date, or null. */
  dueDate: string | null;
  answer: { status: string; note: string | null } | null;
}

const CHOICES: Array<{ status: CheckInStatus; label: string; icon: typeof Check; on: string }> = [
  { status: 'on_track', label: 'On track', icon: Check, on: 'border-green bg-green-soft text-[#166534]' },
  { status: 'blocked', label: 'Blocked', icon: OctagonAlert, on: 'border-red bg-red-soft text-red-deep' },
  { status: 'done', label: 'Done', icon: CircleCheckBig, on: 'border-primary bg-accent text-accent-dark' },
];

/**
 * One row per task, three big chips each. Every tap saves at once, so the
 * whole check-in is a few taps with nothing to submit. "Blocked" opens a
 * one-line note so the manager knows what is in the way.
 */
export function CheckInList({ tasks, onAnswer }: {
  tasks: CheckInTask[];
  /** Saves one answer; resolves false when it did not go through. */
  onAnswer: (taskId: string, status: CheckInStatus, note?: string) => Promise<boolean>;
}) {
  const [answers, setAnswers] = useState<Record<string, { status: string; note: string | null }>>(
    () => Object.fromEntries(tasks.filter((t) => t.answer).map((t) => [t.id, t.answer!])),
  );
  const [notes, setNotes] = useState<Record<string, string>>(
    () => Object.fromEntries(tasks.map((t) => [t.id, t.answer?.note ?? ''])),
  );
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function answer(taskId: string, status: CheckInStatus, note?: string) {
    const previous = answers[taskId];
    setAnswers((a) => ({ ...a, [taskId]: { status, note: note ?? null } })); // optimistic
    setSaving(taskId);
    setError(null);
    const ok = await onAnswer(taskId, status, note);
    setSaving(null);
    if (!ok) {
      setAnswers((a) => {
        const next = { ...a };
        if (previous) next[taskId] = previous; else delete next[taskId];
        return next;
      });
      setError('That answer did not save. Please try again.');
    }
  }

  const answeredCount = tasks.filter((t) => answers[t.id]).length;

  return (
    <div>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {tasks.map((task) => {
          const current = answers[task.id]?.status;
          return (
            <li key={task.id} className="rounded-xl border border-border bg-card p-3">
              <div className="mb-2 min-w-0">
                <div className="truncate text-sm font-semibold text-foreground" title={task.name}>{task.name}</div>
                <div className="text-xs text-muted-foreground">
                  {task.projectName}{task.dueDate ? ` · due ${formatDateOnly(task.dueDate)}` : ''}
                </div>
              </div>
              <div className="flex gap-1.5 sm:gap-2" role="radiogroup" aria-label={`How is "${task.name}" going?`}>
                {CHOICES.map(({ status, label, icon: Icon, on }) => (
                  <button
                    key={status}
                    type="button"
                    role="radio"
                    aria-checked={current === status}
                    disabled={saving === task.id}
                    onClick={() => void answer(task.id, status, status === 'blocked' ? notes[task.id] || undefined : undefined)}
                    className={cn(
                      'flex min-h-10 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-lg border px-1.5 text-[13px] font-semibold transition-colors sm:gap-1.5 sm:px-2',
                      current === status ? on : 'border-border bg-card text-muted-foreground hover:bg-secondary',
                    )}
                  >
                    <Icon size={15} aria-hidden className="shrink-0" /> {label}
                  </button>
                ))}
              </div>
              {current === 'blocked' && (
                <form
                  className="mt-2.5 flex gap-2"
                  onSubmit={(e) => { e.preventDefault(); void answer(task.id, 'blocked', notes[task.id].trim() || undefined); }}
                >
                  <input
                    value={notes[task.id]}
                    onChange={(e) => setNotes((n) => ({ ...n, [task.id]: e.target.value }))}
                    maxLength={500}
                    placeholder="What's in the way? (optional)"
                    aria-label={`What is blocking "${task.name}"`}
                    className="min-w-0 flex-1 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
                  />
                  <button type="submit" disabled={saving === task.id} className="min-h-10 cursor-pointer rounded-lg bg-primary px-3 text-[13px] font-semibold text-primary-foreground">Save</button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
      {error && <p role="alert" className="mt-3 text-sm text-red">{error}</p>}
      <p role="status" className="mt-3 text-xs text-muted-foreground">
        {answeredCount === tasks.length ? 'All answered. Thank you, that is your check-in done.' : `${answeredCount} of ${tasks.length} answered. Each tap saves.`}
      </p>
    </div>
  );
}
