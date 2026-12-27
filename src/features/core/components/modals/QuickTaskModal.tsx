'use client';

import React from 'react';
import { CalendarDays, SlidersHorizontal } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { PRIORITY_META, type CreateTaskInput, type MemberInfo, type TaskPriority } from '@/features/core/model';
import { quickDueOptions, scheduleForDueDate } from '@/features/core/model/quick-task';
import { localDateString } from '@/shared/utils/date-only';
import { cn } from '@/lib/utils';

/**
 * Teammates shown as one-tap chips. Past this, the rest sit in a compact
 * "Someone else" list so a big project never turns the form into a wall.
 */
const MAX_ASSIGNEE_CHIPS = 4;

/** Value meaning "no one yet" for the assignee choice. */
const UNASSIGNED = '';

/** Priorities in the order people think about them: least to most pressing. */
const PRIORITY_CHOICES: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];

/** What the quick form has gathered — handed to the full form on "More details". */
export interface QuickTaskDraft {
  name: string;
  assignee: string;
  dueDate: string;
  priority: TaskPriority;
}

const CHIP = 'min-h-9 cursor-pointer rounded-lg px-3 text-[13px] transition-colors duration-150';
const CHIP_ON = 'border-[1.5px] border-primary bg-accent font-semibold text-accent-dark';
const CHIP_OFF = 'border border-border bg-card text-muted-foreground hover:bg-secondary';
const QUESTION = 'mb-2 block text-[13px] font-semibold text-foreground';

/**
 * Create a task by answering four questions — what, who, when, how urgent —
 * with one typed line and three rows of taps. Everything else (description,
 * tags, files, subtasks…) lives behind "More details" or on the task itself.
 *
 * Enter creates the task and closes. "Create and add another" keeps the
 * form open with the same person, date and priority, so a list of related
 * tasks is a matter of typing names.
 */
export function QuickTaskModal({ projectName, members, currentUserId, onCreate, onMoreOptions, onClose }: {
  projectName?: string;
  members: MemberInfo[];
  /** Pre-selected as the assignee: the person creating a task usually owns it. */
  currentUserId: string;
  /** Inserts the task (optimistically) and resolves to its id, or null on failure. */
  onCreate: (input: CreateTaskInput) => Promise<string | null>;
  /** Switch to the full form, carrying over what has been chosen so far. */
  onMoreOptions: (draft: QuickTaskDraft) => void;
  onClose: () => void;
}) {
  const today = React.useMemo(() => localDateString(), []);
  const dueOptions = React.useMemo(() => quickDueOptions(today), [today]);

  const isMember = members.some((m) => m.id === currentUserId);
  const [name, setName] = React.useState('');
  const [assignee, setAssignee] = React.useState(isMember ? currentUserId : UNASSIGNED);
  const [dueDate, setDueDate] = React.useState('');
  const [priority, setPriority] = React.useState<TaskPriority>('medium');
  const [createdCount, setCreatedCount] = React.useState(0);
  const nameRef = React.useRef<HTMLInputElement>(null);

  // Members load asynchronously; select "me" once I appear, unless the
  // person has already chosen someone.
  const touchedAssignee = React.useRef(false);
  React.useEffect(() => {
    if (!touchedAssignee.current && isMember) setAssignee(currentUserId);
  }, [isMember, currentUserId]);

  // "Me" first, then teammates; the overflow goes to the select.
  const others = members.filter((m) => m.id !== currentUserId);
  const chipMembers = others.slice(0, MAX_ASSIGNEE_CHIPS);
  const overflowMembers = others.slice(MAX_ASSIGNEE_CHIPS);
  const assigneeInOverflow = overflowMembers.some((m) => m.id === assignee);
  const customDate = dueDate !== '' && !dueOptions.some((o) => o.date === dueDate);

  const chooseAssignee = (id: string) => { touchedAssignee.current = true; setAssignee(id); };

  /**
   * The store inserts the task optimistically, so the form does not wait for
   * the server: it closes (or clears for the next task) at once. A refused
   * write is rolled back and reported by the store's own error toast.
   */
  function create(keepOpen: boolean) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const { start, duration } = scheduleForDueDate(today, dueDate || null);
    void onCreate({
      name: trimmed,
      assignee: assignee || undefined,
      priority,
      start,
      duration,
      dueDate: dueDate || undefined,
    });
    if (!keepOpen) { onClose(); return; }
    // Same who/when/how — only the name changes for the next one.
    setName('');
    setCreatedCount((n) => n + 1);
    nameRef.current?.focus();
  }

  const close = () => {
    // Only a typed, unsaved name is worth confirming; taps are cheap to redo.
    if (name.trim() && !window.confirm('Discard this task?')) return;
    onClose();
  };

  const canCreate = name.trim().length > 0;

  return (
    <Modal open onClose={close} label="New task" className="w-[min(520px,94vw)] p-5 sm:p-6">
      <form onSubmit={(e) => { e.preventDefault(); create(false); }}>
        <div className="mb-5 flex items-baseline justify-between gap-3">
          <h2 className="m-0 text-lg font-extrabold tracking-[-0.2px] text-foreground">New task</h2>
          {projectName && <span className="truncate text-xs text-muted-foreground">{projectName}</span>}
        </div>

        <label className={QUESTION} htmlFor="quick-task-name">What needs doing?</label>
        <input
          id="quick-task-name"
          ref={nameRef}
          autoFocus
          required
          maxLength={200}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Send the venue contract"
          className="mb-5 w-full rounded-btn border border-border bg-card px-3.5 py-[11px] text-sm font-semibold text-foreground outline-none focus:border-primary focus:shadow-[0_0_0_3px_rgba(254,128,41,0.12)]"
        />

        <fieldset className="mb-5 border-0 p-0">
          <legend className={QUESTION}>Who&apos;s doing it?</legend>
          <div className="flex flex-wrap gap-2">
            {isMember && (
              <button type="button" aria-pressed={assignee === currentUserId} onClick={() => chooseAssignee(currentUserId)} className={cn(CHIP, assignee === currentUserId ? CHIP_ON : CHIP_OFF)}>Me</button>
            )}
            {chipMembers.map((m) => (
              <button key={m.id} type="button" aria-pressed={assignee === m.id} onClick={() => chooseAssignee(m.id)} className={cn(CHIP, 'max-w-[160px] truncate', assignee === m.id ? CHIP_ON : CHIP_OFF)}>{m.name}</button>
            ))}
            {overflowMembers.length > 0 && (
              <select
                aria-label="Someone else"
                value={assigneeInOverflow ? assignee : ''}
                onChange={(e) => { if (e.target.value) chooseAssignee(e.target.value); }}
                className={cn(CHIP, 'pr-2', assigneeInOverflow ? CHIP_ON : CHIP_OFF)}
              >
                <option value="">Someone else…</option>
                {overflowMembers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            )}
            <button type="button" aria-pressed={assignee === UNASSIGNED} onClick={() => chooseAssignee(UNASSIGNED)} className={cn(CHIP, assignee === UNASSIGNED ? CHIP_ON : CHIP_OFF)}>No one yet</button>
          </div>
        </fieldset>

        <fieldset className="mb-5 border-0 p-0">
          <legend className={QUESTION}>When is it due?</legend>
          <div className="flex flex-wrap items-center gap-2">
            {dueOptions.map((o) => (
              <button key={o.id} type="button" aria-pressed={dueDate === o.date} onClick={() => setDueDate(o.date)} className={cn(CHIP, dueDate === o.date ? CHIP_ON : CHIP_OFF)}>{o.label}</button>
            ))}
            <button type="button" aria-pressed={dueDate === ''} onClick={() => setDueDate('')} className={cn(CHIP, dueDate === '' ? CHIP_ON : CHIP_OFF)}>No date</button>
            <label className={cn(CHIP, 'relative flex items-center gap-1.5', customDate ? CHIP_ON : CHIP_OFF)}>
              <CalendarDays size={14} aria-hidden />
              <span className="sr-only">Pick a date</span>
              <input type="date" value={customDate ? dueDate : ''} onChange={(e) => setDueDate(e.target.value)} className="w-[120px] border-0 bg-transparent text-[13px] text-inherit outline-none" />
            </label>
          </div>
        </fieldset>

        <fieldset className="mb-6 border-0 p-0">
          <legend className={QUESTION}>How urgent?</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="How urgent?">
            {PRIORITY_CHOICES.map((p) => (
              <button key={p} type="button" role="radio" aria-checked={priority === p} onClick={() => setPriority(p)} className={cn(CHIP, priority === p ? CHIP_ON : CHIP_OFF)}>
                {PRIORITY_META[p]?.label ?? p}
              </button>
            ))}
          </div>
        </fieldset>

        {createdCount > 0 && (
          <p role="status" className="mb-4 text-xs text-muted-foreground">{createdCount} task{createdCount > 1 ? 's' : ''} added. Keep going, or press Esc when you&apos;re done.</p>
        )}

        {/* Two rows: secondary links, then the two create buttons side by side
            (they share the width on phones instead of stacking unevenly). */}
        <div className="mb-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onMoreOptions({ name, assignee, dueDate, priority })}
            className="flex min-h-11 cursor-pointer items-center gap-1.5 border-0 bg-transparent px-1 text-[13px] font-semibold text-muted-foreground"
          >
            <SlidersHorizontal size={14} aria-hidden /> More details
          </button>
          <button type="button" onClick={close} className="min-h-11 cursor-pointer border-0 bg-transparent px-2 text-[13px] font-semibold text-muted-foreground hover:text-foreground">
            Cancel
          </button>
        </div>
        <div className="flex gap-2 sm:justify-end">
          <button type="button" disabled={!canCreate} onClick={() => create(true)} className="min-h-11 flex-1 cursor-pointer whitespace-nowrap rounded-lg border border-border px-3 text-sm font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none sm:px-4">
            {/* The full label does not fit half a phone screen. */}
            <span className="sm:hidden">Add another</span>
            <span className="hidden sm:inline">Create and add another</span>
          </button>
          <button type="submit" disabled={!canCreate} className="min-h-11 flex-1 cursor-pointer whitespace-nowrap rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none sm:px-5">
            Create task
          </button>
        </div>
      </form>
    </Modal>
  );
}
