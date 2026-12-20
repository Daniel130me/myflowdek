'use client';

import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import {
  TODAY,
  type TimesheetEntry, type Task, type Project,
} from '@/features/flowdeck/model';
import { dataColorStyle } from '@/features/flowdeck/model/palette';
import { SectionHeader, Avatar, useProjectMembers } from '../ui';
import { cn } from '@/lib/utils';
import { useViewport } from '../../hooks/useViewport';
import { toast } from 'sonner';
import {
  ChevronLeft, ChevronRight, Clock, BarChart3, AlertTriangle,
  Send, X, StickyNote, CheckCircle, ClipboardList,
} from 'lucide-react';

/* -------------------------------------------------------------------------- */
/*  Types & Props                                                              */
/* -------------------------------------------------------------------------- */

interface TimesheetViewProps {
  timesheets: TimesheetEntry[];
  tasks: Task[];
  projects: Record<string, Project>;
  currentProjectId: string | null;
  currentUserId: string;
  onAddEntry: (entry: TimesheetEntry) => void;
  onUpdateEntry: (id: string, patch: Partial<TimesheetEntry>) => void;
  onDeleteEntry: (id: string) => void;
  /**
   * Submit a batch of entries for approval (POST /api/timesheets/submit).
   * If omitted, the view falls back to marking each entry as submitted via
   * `onUpdateEntry` (legacy behaviour — not persisted through the dedicated
   * submit endpoint).
   */
  onSubmit?: (entryIds: string[]) => void | Promise<void>;
  /**
   * Approve a batch of submitted entries (POST /api/timesheets/approve).
   * Only project OWNER/ADMIN can call this successfully (the server enforces
   * the APPROVE_TIMESHEETS capability). If omitted, the Approve button is
   * not rendered.
   */
  onApprove?: (entryIds: string[]) => void | Promise<void>;
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function getWeekDays(date: Date): Date[] {
  const d = new Date(date);
  const diff = d.getDate() - ((d.getDay() + 6) % 7);
  const monday = new Date(d.setDate(diff));
  return Array.from({ length: 7 }, (_, i) => {
    const dd = new Date(monday);
    dd.setDate(monday.getDate() + i);
    return dd;
  });
}

function fmtDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function fmtWeekRange(days: Date[]): string {
  const start = days[0];
  const end = days[6];
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
  const s = start.toLocaleDateString('en-US', opts);
  const e = end.toLocaleDateString('en-US', { ...opts, year: 'numeric' });
  return `${s} \u2013 ${e}`;
}

function isToday(d: Date): boolean {
  return (
    d.getFullYear() === TODAY.getFullYear() &&
    d.getMonth() === TODAY.getMonth() &&
    d.getDate() === TODAY.getDate()
  );
}

/* -------------------------------------------------------------------------- */
/*  Styles (migrated from inline style objects to Tailwind utilities)         */
/* -------------------------------------------------------------------------- */

/** Shared icon-button style for the week nav (was the `btnStyle` object). */
const NAV_BTN =
  'flex cursor-pointer items-center justify-center rounded-lg border border-border bg-card px-2 py-1.5 text-foreground transition-colors duration-150';

/** Neutral summary-card surface (radius 12 + hairline shadow). */
const SUMMARY_CARD =
  'rounded-xl border border-border bg-card shadow-[0_1px_3px_rgba(0,0,0,0.04)]';

const SUMMARY_LABEL_ROW = 'mb-0.5 flex items-center gap-1.5';

/** Sticky table regions — solid bg + inset shadow replaces the cell border,
 * which border-collapse does not paint on sticky cells. */
/* Sticky first column: while the 680px grid is panned on a phone, the task
   name must stay pinned (audit Table 6.1). Solid bg + inset shadow replace
   the cell border, which border-collapse does not paint on sticky cells. */
const STICKY_FIRST_HEADER = 'sticky left-0 z-[3] bg-muted shadow-[inset_-1px_0_0_var(--border)]';
/* Sticky header row: the grid scrolls inside a bounded panel once it outgrows
   the viewport, so the day labels stay visible (documents.module.css pattern,
   audit Table 6.1). z-index 2 sits under the corner cell (3) but above rows. */
const STICKY_THEAD = 'sticky top-0 z-[2] bg-muted';
const STICKY_FIRST_CELL = 'sticky left-0 z-[1] bg-card shadow-[inset_-1px_0_0_var(--border)]';

/* -------------------------------------------------------------------------- */
/*  Component                                                                  */
/* -------------------------------------------------------------------------- */

export function TimesheetView({
  timesheets, tasks, projects, currentProjectId, currentUserId,
  onAddEntry, onUpdateEntry, onDeleteEntry, onSubmit, onApprove,
}: TimesheetViewProps) {
  const { isMobile } = useViewport();
  const { members } = useProjectMembers(currentProjectId);
  const [selectedMember, setSelectedMember] = useState(currentUserId);
  const selectedUserId = members.some(m => m.id === selectedMember) ? selectedMember : currentUserId;
  const [weekOffset, setWeekOffset] = useState(0);
  const [notePopover, setNotePopover] = useState<{ taskId: string; dateKey: string; entryId: string } | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [focusedCell, setFocusedCell] = useState<string | null>(null);
  const noteInputRef = useRef<HTMLInputElement | null>(null);

  /* Week days */
  const weekDays = useMemo(() => {
    const base = new Date(TODAY);
    base.setDate(base.getDate() + weekOffset * 7);
    return getWeekDays(base);
  }, [weekOffset]);

  const weekKeys = useMemo(() => weekDays.map(fmtDateKey), [weekDays]);

  /* Tasks assigned to selected user in current project (top-level only) */
  const userTasks = useMemo(() => {
    return tasks.filter(t => t.assignee === selectedUserId && !t.parentId);
  }, [tasks, selectedUserId]);

  /* Build lookup: taskId+dateKey → TimesheetEntry */
  const entryMap = useMemo(() => {
    const map = new Map<string, TimesheetEntry>();
    for (const e of timesheets) {
      if (e.userId === selectedUserId && weekKeys.includes(e.date)) {
        map.set(`${e.taskId}::${e.date}`, e);
      }
    }
    return map;
  }, [timesheets, selectedUserId, weekKeys]);

  /* Week entries for submit */
  const weekEntries = useMemo(() => {
    return timesheets.filter(
      e => e.userId === selectedUserId && weekKeys.includes(e.date)
    );
  }, [timesheets, selectedUserId, weekKeys]);

  /* Summary stats */
  const totalHours = useMemo(() => {
    return weekEntries.reduce((sum, e) => sum + e.hours, 0);
  }, [weekEntries]);

  const capacity = 40;
  const utilization = capacity > 0 ? Math.round((totalHours / capacity) * 100) : 0;
  const isOvertime = totalHours > capacity;

  /* Daily totals */
  const dailyTotals = useMemo(() => {
    return weekKeys.map(dateKey =>
      weekEntries.filter(e => e.date === dateKey).reduce((sum, e) => sum + e.hours, 0)
    );
  }, [weekEntries, weekKeys]);

  /* Week navigation */
  const goPrev = useCallback(() => setWeekOffset(w => w - 1), []);
  const goNext = useCallback(() => setWeekOffset(w => w + 1), []);
  const goToday = useCallback(() => setWeekOffset(0), []);

  /* Handle hour input */
  const handleHourChange = useCallback((taskId: string, dateKey: string, value: string) => {
    if (selectedUserId !== currentUserId) return;
    const numVal = value === '' ? 0 : parseFloat(value);
    if (isNaN(numVal) || numVal < 0 || numVal > 24) return;

    const key = `${taskId}::${dateKey}`;
    const existing = entryMap.get(key);
    if (existing?.submitted) return;

    if (existing) {
      if (numVal === 0) {
        onDeleteEntry(existing.id);
      } else {
        onUpdateEntry(existing.id, { hours: numVal });
      }
    } else if (numVal > 0) {
      const entry: TimesheetEntry = {
        id: 'ts_' + Math.random().toString(36).slice(2, 8),
        userId: selectedUserId,
        projectId: currentProjectId || '',
        taskId,
        date: dateKey,
        hours: numVal,
        note: '',
        submitted: false,
        approved: false,
        createdAt: new Date().toISOString(),
      };
      onAddEntry(entry);
    }
  }, [entryMap, selectedUserId, currentUserId, currentProjectId, onAddEntry, onUpdateEntry, onDeleteEntry]);

  /* Note popover */
  const openNotePopover = useCallback((taskId: string, dateKey: string) => {
    const key = `${taskId}::${dateKey}`;
    const entry = entryMap.get(key);
    if (!entry) return;
    setNotePopover({ taskId, dateKey, entryId: entry.id });
    setNoteDraft(entry.note || '');
    setTimeout(() => noteInputRef.current?.focus(), 50);
  }, [entryMap]);

  const saveNote = useCallback(() => {
    if (!notePopover || selectedUserId !== currentUserId) return;
    onUpdateEntry(notePopover.entryId, { note: noteDraft });
    setNotePopover(null);
    setNoteDraft('');
  }, [notePopover, noteDraft, onUpdateEntry, selectedUserId, currentUserId]);

  /* Submit for approval — uses the dedicated /api/timesheets/submit endpoint
   * when `onSubmit` is provided (the canonical path). Falls back to the
   * legacy "mark each entry submitted via onUpdateEntry" behaviour when the
   * caller hasn't wired the dedicated submit handler. */
  const handleSubmit = useCallback(async () => {
    const unsubmitted = weekEntries.filter(e => !e.submitted);
    if (unsubmitted.length === 0) {
      toast.info('All entries already submitted');
      return;
    }
    if (onSubmit) {
      try {
        await onSubmit(unsubmitted.map(e => e.id));
        toast.success(`${unsubmitted.length} time ${unsubmitted.length === 1 ? 'entry' : 'entries'} submitted for approval`);
      } catch {
        toast.error('Failed to submit entries for approval');
      }
      return;
    }
    for (const e of unsubmitted) {
      onUpdateEntry(e.id, { submitted: true });
    }
    toast.success(`${unsubmitted.length} time ${unsubmitted.length === 1 ? 'entry' : 'entries'} submitted for approval`);
  }, [weekEntries, onUpdateEntry, onSubmit]);

  /* Approve submitted entries — uses the dedicated /api/timesheets/approve
   * endpoint when `onApprove` is provided. */
  const handleApprove = useCallback(async () => {
    const submittedNotApproved = weekEntries.filter(e => e.submitted && !e.approved);
    if (submittedNotApproved.length === 0) {
      toast.info('No entries pending approval');
      return;
    }
    if (!onApprove) return;
    try {
      await onApprove(submittedNotApproved.map(e => e.id));
      toast.success(`${submittedNotApproved.length} entr${submittedNotApproved.length === 1 ? 'y' : 'ies'} approved`);
    } catch {
      toast.error('Failed to approve entries');
    }
  }, [weekEntries, onApprove]);

  /* Get hours for a cell */
  const getCellHours = (taskId: string, dateKey: string): number => {
    return entryMap.get(`${taskId}::${dateKey}`)?.hours || 0;
  };

  /* Get row total */
  const getRowTotal = (taskId: string): number => {
    return weekKeys.reduce((sum, dk) => sum + getCellHours(taskId, dk), 0);
  };

  /* Get note for a cell */
  const getCellNote = (taskId: string, dateKey: string): string => {
    return entryMap.get(`${taskId}::${dateKey}`)?.note || '';
  };

  /* Check if cell has a note */
  const hasNote = (taskId: string, dateKey: string): boolean => {
    return !!getCellNote(taskId, dateKey);
  };

  /* All submitted? */
  const allSubmitted = weekEntries.length > 0 && weekEntries.every(e => e.submitted);

  /* Close note popover on outside click */
  useEffect(() => {
    if (!notePopover) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-note-popover]')) return;
      saveNote();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [notePopover, saveNote]);

  /* ---- Render ---- */
  const member = members.find(m => m.id === selectedUserId);
  const projectName = (currentProjectId && projects[currentProjectId]?.name) || '';

  const summaryBar = (
    <div className={cn('flex flex-wrap', isMobile ? 'mb-3.5 gap-2' : 'mb-4.5 gap-3.5')}>
      <div className={cn(SUMMARY_CARD, 'min-w-[120px] flex-1', isMobile ? 'px-3.5 py-2.5' : 'px-4.5 py-3.5')}>
        <div className={SUMMARY_LABEL_ROW}>
          <Clock size={isMobile ? 13 : 15} className="text-primary" />
          <span className={cn('font-semibold uppercase tracking-[0.6px] text-muted-foreground', isMobile ? 'text-[10.5px]' : 'text-[11.5px]')}>Total Hours</span>
        </div>
        <div className={cn('font-bold', isMobile ? 'text-[20px]' : 'text-2xl')}>{totalHours}h</div>
      </div>
      <div className={cn(SUMMARY_CARD, 'min-w-[120px] flex-1', isMobile ? 'px-3.5 py-2.5' : 'px-4.5 py-3.5')}>
        <div className={SUMMARY_LABEL_ROW}>
          <BarChart3 size={isMobile ? 13 : 15} className="text-teal" />
          <span className={cn('font-semibold uppercase tracking-[0.6px] text-muted-foreground', isMobile ? 'text-[10.5px]' : 'text-[11.5px]')}>Capacity</span>
        </div>
        <div className={cn('font-bold', isMobile ? 'text-[20px]' : 'text-2xl')}>{capacity}h</div>
      </div>
      <div className={cn(
        'min-w-[120px] flex-1 rounded-xl border',
        isMobile ? 'px-3.5 py-2.5' : 'px-4.5 py-3.5',
        isOvertime ? 'border-[#FECACA] bg-red-soft' : 'border-[#BBF7D0] bg-green-soft',
      )}>
        <div className={SUMMARY_LABEL_ROW}>
          {isOvertime ? <AlertTriangle size={isMobile ? 13 : 15} className="text-red" /> : <CheckCircle size={isMobile ? 13 : 15} className="text-green" />}
          <span className={cn('font-semibold uppercase tracking-[0.6px]', isMobile ? 'text-[10.5px]' : 'text-[11.5px]', isOvertime ? 'text-red' : 'text-green')}>Utilization</span>
        </div>
        <div className={cn('font-bold', isMobile ? 'text-[20px]' : 'text-2xl', isOvertime ? 'text-red' : 'text-green')}>
          {utilization}%
          {isOvertime && <span className={cn('ml-1.5 font-semibold', isMobile ? 'text-[10px]' : 'text-[11px]')}>OVERTIME</span>}
        </div>
      </div>
    </div>
  );

  const weekNav = (
    <div className={cn('flex items-center', isMobile ? 'mb-2.5 gap-1.5' : 'mb-3.5 gap-2.5')}>
      <button onClick={goPrev} className={NAV_BTN} title="Previous week">
        <ChevronLeft size={isMobile ? 16 : 18} />
      </button>
      <div className={cn('text-center font-semibold text-foreground', isMobile ? 'min-w-[140px] text-[13px]' : 'min-w-[200px] text-sm')}>
        {fmtWeekRange(weekDays)}
      </div>
      <button onClick={goNext} className={NAV_BTN} title="Next week">
        <ChevronRight size={isMobile ? 16 : 18} />
      </button>
      <button onClick={goToday} className={cn(
        NAV_BTN,
        'rounded-lg bg-accent font-semibold text-primary',
        isMobile ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-[5px] text-xs',
      )}>
        Today
      </button>
    </div>
  );

  const memberSelector = (
    <div className={cn('mb-2.5 flex flex-wrap items-center gap-1.5', isMobile ? 'mb-2.5' : 'mb-3.5')}>
      <span className="mr-0.5 text-xs font-semibold text-muted-foreground">Member:</span>
      {members.map(m => (
        <button
          key={m.id}
          onClick={() => setSelectedMember(m.id)}
          style={dataColorStyle(m.color || '#64748b')}
          className={cn(
            'flex cursor-pointer items-center gap-[5px] rounded-[20px] border-0 px-2.5 py-1 font-semibold transition-colors duration-150',
            isMobile ? 'text-[11px]' : 'text-xs',
            selectedUserId === m.id ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground',
          )}
        >
          <Avatar id={m.id} size={18} />
          {m.name.split(' ')[0]}
        </button>
      ))}
    </div>
  );

  /* Empty state */
  if (userTasks.length === 0) {
    return (
      <div>
        <SectionHeader title="Timesheet" subtitle={[member?.name || 'Team member', projectName].filter(Boolean).join(' • ')} />
        {weekNav}
        {memberSelector}
        <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-card px-5 py-[60px]">
          <ClipboardList size={48} className="mb-4 text-ink-faint" />
          <div className="mb-1.5 text-[15px] font-semibold text-foreground">
            No assigned tasks
          </div>
          <div className="text-center text-[13px] text-muted-foreground">
            {member?.name} has no tasks assigned in this project. Assign tasks to see the timesheet grid.
          </div>
        </div>
      </div>
    );
  }

  /* ---- Desktop Table ---- */
  const headerCellCls = cn(
    'whitespace-nowrap text-center font-bold uppercase tracking-[0.6px] text-muted-foreground',
    isMobile ? 'px-1 py-2 text-[10px]' : 'px-2 py-2.5 text-[11.5px]',
  );

  /* Hour-cell input; the focused variant swaps the border/background pair. */
  const cellInputCls = (focused: boolean) => cn(
    'rounded-md p-0 text-center font-semibold text-foreground outline-none transition-colors duration-150',
    isMobile ? 'h-7 w-10 text-xs' : 'h-8 w-13 text-[13px]',
    focused ? 'border-2 border-primary bg-accent' : 'border border-border bg-card',
  );

  const desktopTable = (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
      <div className="max-h-[min(600px,70dvh)] overflow-auto">
        <table className="w-full min-w-[680px] border-collapse">
          <thead>
            <tr className="bg-muted">
              <th className={cn(headerCellCls, STICKY_FIRST_HEADER, 'top-0 text-left', isMobile ? 'w-[120px] pl-3' : 'w-[220px] pl-4')}>Task</th>
              {weekDays.map((d, i) => (
                <th key={i} className={cn(headerCellCls, STICKY_THEAD, 'sticky', isToday(d) && 'text-primary')}>
                  {DAY_LABELS[i]} {d.getDate()}
                  {isToday(d) && (
                    <span className="absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-primary" />
                  )}
                </th>
              ))}
              <th className={cn(headerCellCls, STICKY_THEAD, 'font-extrabold text-foreground')}>Total</th>
            </tr>
          </thead>
          <tbody>
            {userTasks.map((task, rowIdx) => {
              const rowTotal = getRowTotal(task.id);
              return (
                <tr key={task.id} className={rowIdx < userTasks.length - 1 ? 'border-b border-line-soft' : undefined}>
                  <td
                    className={cn(
                      STICKY_FIRST_CELL,
                      'max-w-[220px] truncate font-medium text-foreground',
                      isMobile ? 'max-w-[120px] px-3 py-1.5 text-xs' : 'px-4 py-2 text-[13px]',
                    )}
                    title={task.name}
                  >
                    {task.name}
                  </td>
                  {weekDays.map((d, colIdx) => {
                    const dk = weekKeys[colIdx];
                    const hours = getCellHours(task.id, dk);
                    const note = hasNote(task.id, dk);
                    const cellKey = `${task.id}::${colIdx}`;
                    return (
                      <td key={colIdx} className={cn('relative text-center', isMobile ? 'px-0.5 py-1' : 'px-1 py-1.5')}>
                        <div className="flex items-center justify-center gap-0.5">
                          <input
                            ref={el => { inputRefs.current[cellKey] = el; }}
                            type="number"
                            min={0}
                            max={24}
                            step={0.5}
                            value={hours || ''}
                            placeholder="—"
                            readOnly={selectedUserId !== currentUserId || Boolean(entryMap.get(task.id + '::' + dk)?.submitted)} onChange={e => handleHourChange(task.id, dk, e.target.value)}
                            onFocus={ev => { setFocusedCell(cellKey); ev.target.select(); }}
                            onBlur={() => setFocusedCell(null)}
                            className={cellInputCls(focusedCell === cellKey)}
                          />
                          {note && (
                            <button
                              onClick={() => openNotePopover(task.id, dk)}
                              title={getCellNote(task.id, dk)}
                              className="flex cursor-pointer items-center border-0 bg-transparent p-0"
                            >
                              <StickyNote size={12} className="text-amber" />
                            </button>
                          )}
                        </div>
                      </td>
                    );
                  })}
                  <td className={cn(
                    'text-center font-bold',
                    isMobile ? 'px-2 py-1.5 text-xs' : 'px-3 py-2 text-[13px]',
                    rowTotal > 0 ? 'text-foreground' : 'text-ink-faint',
                  )}>
                    {rowTotal || '\u2014'}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-border bg-muted">
              <td className={cn(headerCellCls, 'text-left font-extrabold text-foreground', isMobile ? 'pl-3 text-[11px]' : 'pl-4 text-xs')}>
                Daily Totals
              </td>
              {dailyTotals.map((total, i) => (
                <td key={i} className={cn(headerCellCls, 'font-extrabold', isMobile ? 'text-[11px]' : 'text-xs', total > 0 ? 'text-foreground' : 'text-ink-faint')}>
                  {total || '\u2014'}
                </td>
              ))}
              <td className={cn(headerCellCls, 'font-extrabold text-primary', isMobile ? 'text-[11px]' : 'text-xs')}>
                {totalHours || '\u2014'}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );

  /* ---- Mobile Card List ---- */
  const mobileCards = (
    <div className="flex flex-col gap-2.5">
      {userTasks.map(task => {
        const rowTotal = getRowTotal(task.id);
        return (
          <div key={task.id} className="rounded-xl border border-border bg-card p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            <div className="mb-2.5 truncate text-[13px] font-semibold text-foreground" title={task.name}>
              {task.name}
            </div>
            <div className="flex flex-col gap-1.5">
              {weekDays.map((d, i) => {
                const dk = weekKeys[i];
                const hours = getCellHours(task.id, dk);
                const note = hasNote(task.id, dk);
                const isTodayCol = isToday(d);
                return (
                  <div key={i} className={cn('flex items-center justify-between rounded-lg px-2.5 py-1.5', isTodayCol ? 'bg-accent' : 'bg-muted')}>
                    <span className={cn('text-xs', isTodayCol ? 'font-bold text-primary' : 'font-medium text-muted-foreground')}>
                      {DAY_LABELS[i]} {d.getDate()}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {note && (
                        <button
                          onClick={() => openNotePopover(task.id, dk)}
                          title={getCellNote(task.id, dk)}
                          className="flex cursor-pointer border-0 bg-transparent p-0"
                        >
                          <StickyNote size={13} className="text-amber" />
                        </button>
                      )}
                      <input
                        type="number"
                        min={0}
                        max={24}
                        step={0.5}
                        value={hours || ''}
                        placeholder="—"
                        readOnly={selectedUserId !== currentUserId || Boolean(entryMap.get(task.id + '::' + dk)?.submitted)} onChange={e => handleHourChange(task.id, dk, e.target.value)}
                        onFocus={e => e.target.select()}
                        className="h-7 w-12 rounded-md border border-border bg-card p-0 text-center text-xs font-semibold text-foreground outline-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-line-soft pt-2">
              <span className="text-[11px] font-semibold text-muted-foreground">Total</span>
              <span className="text-sm font-bold text-foreground">{rowTotal}h</span>
            </div>
          </div>
        );
      })}
    </div>
  );

  /* ---- Submit button ---- */
  const submitBtn = weekEntries.length > 0 ? (
    <button
      onClick={handleSubmit}
      disabled={allSubmitted || selectedUserId !== currentUserId}
      className={cn(
        'flex items-center gap-1.5 rounded-btn border-0 font-semibold transition-colors duration-150',
        isMobile ? 'px-3.5 py-2 text-xs' : 'px-4.5 py-[9px] text-[13px]',
        allSubmitted
          ? 'cursor-default bg-green-soft text-green opacity-80'
          : 'cursor-pointer bg-primary text-white shadow-[0_2px_8px_rgba(254,128,41,0.25)]',
      )}
    >
      {allSubmitted ? (
        <><CheckCircle size={isMobile ? 14 : 16} /> Submitted</>
      ) : (
        <><Send size={isMobile ? 14 : 16} /> Submit for Approval</>
      )}
    </button>
  ) : null;

  /* ---- Approve button (managers only — server enforces capability) ----
   * Renders when the caller wires `onApprove` AND there are submitted-but-
   * not-yet-approved entries in the current week. */
  const hasSubmittedNotApproved = weekEntries.some(e => e.submitted && !e.approved);
  const approveBtn = (onApprove && hasSubmittedNotApproved) ? (
    <button
      onClick={handleApprove}
      className={cn(
        'flex items-center gap-1.5 rounded-btn border-0 font-semibold text-white transition-colors duration-150',
        isMobile ? 'px-3.5 py-2 text-xs' : 'px-4.5 py-[9px] text-[13px]',
        'cursor-pointer bg-green shadow-[0_2px_8px_rgba(22,163,74,0.25)]',
      )}
    >
      <CheckCircle size={isMobile ? 14 : 16} /> Approve
    </button>
  ) : null;

  const headerActions = (
    <div className="flex gap-2">
      {approveBtn}
      {submitBtn}
    </div>
  );

  /* ---- Note Popover ---- */
  const notePopoverEl = notePopover ? (
    <div
      data-note-popover
      className="fixed left-1/2 top-1/2 z-[100] w-[320px] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-card p-5 shadow-[0_20px_60px_rgba(0,0,0,0.15)]"
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-bold text-foreground">Add Note</span>
        <button
          onClick={() => setNotePopover(null)}
          className="cursor-pointer rounded-md border-0 bg-transparent p-1 text-muted-foreground"
        >
          <X size={16} />
        </button>
      </div>
      <div className="mb-2.5 text-xs text-muted-foreground">
        {notePopover.dateKey} \u2022 {tasks.find(t => t.id === notePopover.taskId)?.name}
      </div>
      <input
        ref={noteInputRef}
        value={noteDraft}
        onChange={e => setNoteDraft(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') saveNote(); if (e.key === 'Escape') setNotePopover(null); }}
        placeholder="What did you work on?"
        className="w-full rounded-lg border border-border bg-muted px-3 py-2 text-[13px] text-foreground outline-none"
      />
      <div className="mt-3 flex justify-end gap-2">
        <button
          onClick={() => setNotePopover(null)}
          className="cursor-pointer rounded-lg border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-muted-foreground"
        >
          Cancel
        </button>
        <button
          onClick={saveNote}
          className="cursor-pointer rounded-lg border-0 bg-primary px-3.5 py-1.5 text-xs font-semibold text-white"
        >
          Save
        </button>
      </div>
    </div>
  ) : null;

  const backdrop = notePopover ? (
    <div
      onClick={() => setNotePopover(null)}
      className="fixed inset-0 z-[99] bg-black/20"
    />
  ) : null;

  return (
    <div>
      <SectionHeader
        title="Timesheet"
        subtitle={[member?.name || 'Team member', projectName].filter(Boolean).join(' • ')}
        right={headerActions}
      />
      {weekNav}
      {memberSelector}
      {summaryBar}
      {isMobile ? mobileCards : desktopTable}
      {backdrop}
      {notePopoverEl}
    </div>
  );
}
