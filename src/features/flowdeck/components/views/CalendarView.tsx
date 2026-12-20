'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { STATUS_META, TODAY, addDays } from '@/features/flowdeck/model';
import { STATUS_PILL_CLASSES } from '@/features/flowdeck/model/palette';
import { SectionHeader } from '../ui';
import { Modal } from '../ui/Modal';
import { useViewport } from '../../hooks/useViewport';
import type { Task } from '@/features/flowdeck/model';
import { cn } from '@/lib/utils';
import { addDateOnlyDays, localDateString, parseDateTimeForCalendar, toDateInputValue } from '@/shared/utils/date-only';

const ICON_BTN_CLASSES = 'flex h-10 w-10 text-foreground shrink-0 cursor-pointer items-center justify-center rounded-btn border border-border bg-muted';

/** Static part of the week/day time-grid task pill; the vertical offset is dynamic. */
const TASK_PILL_CLASSES = 'absolute inset-x-0.5 z-[2] cursor-pointer touch-none truncate rounded px-[5px] py-0.5 text-[10px] font-semibold';

/** Status → dot color, reusing the status text-token backgrounds from globals.css. */
const STATUS_DOT_CLASSES: Record<string, string> = {
  backlog: 'bg-status-backlog-fg',
  in_progress: 'bg-status-progress-fg',
  review: 'bg-status-review-fg',
  done: 'bg-status-done-fg',
};

function statusDotClasses(status: string): string {
  return STATUS_DOT_CLASSES[status] ?? 'bg-muted-foreground';
}

function taskPillClasses(status: string): string {
  return STATUS_PILL_CLASSES[status as keyof typeof STATUS_PILL_CLASSES] ?? 'bg-muted text-foreground';
}

const DAY_NAMES_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOUR_START = 6;
const HOUR_END = 21; // 9pm (exclusive), so 6am-9pm = 16 hours
const CELL_HEIGHT = 48;

function getHourFromDate(dateStr: string): number {
  const d = parseDateTimeForCalendar(dateStr);
  const h = d.getHours();
  return h < HOUR_START ? HOUR_START : h >= HOUR_END ? HOUR_END - 1 : h;
}

function getDateStr(d: Date): string {
  return localDateString(d);
}

function getWeekStart(cursor: Date): Date {
  const d = new Date(cursor);
  const day = d.getDay();
  d.setDate(d.getDate() - day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function CalendarView({ tasks, onOpenTask, onQuickAdd, onUpdateTaskDueDate }: { tasks: Task[]; onOpenTask: (id: string) => void; onQuickAdd?: (name: string, start: string) => void; onUpdateTaskDueDate?: (taskId: string, newDate: string) => void }) {
  const { isMobile } = useViewport();
  const [mobileAgenda, setMobileAgenda] = useState(true);
  const [agendaTaskName, setAgendaTaskName] = useState('');
  const [agendaTaskDate, setAgendaTaskDate] = useState('');
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'day'>('month');
  const [cursor, setCursor] = useState(new Date(TODAY.getFullYear(), TODAY.getMonth(), 1));
  const [addingOnDate, setAddingOnDate] = useState<string | null>(null);
  // Month-view day detail (set by tapping a "+N" overflow badge).
  const [detailDate, setDetailDate] = useState<string | null>(null);
  const addInputRef = useRef<HTMLInputElement>(null);

  // Drag state
  const [dragTask, setDragTask] = useState<{ id: string; name: string; status: string } | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ taskId: string; mouseX: number; mouseY: number } | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (addingOnDate && addInputRef.current) {
      addInputRef.current.focus();
    }
  }, [addingOnDate]);

  // Global pointermove/pointerup for drag (audit H-25: Pointer Events work
  // for mouse, touch and pen alike — the old mouse-event API made calendar
  // reschedule impossible on phones).
  const handlePointerMove = useCallback((e: React.PointerEvent | PointerEvent) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.mouseX;
    const dy = e.clientY - dragStartRef.current.mouseY;
    // Only start visual drag after 4px movement
    if (!dragTask && (Math.abs(dx) < 4 && Math.abs(dy) < 4)) return;
    if (dragTask) {
      setDragPos({ x: e.clientX, y: e.clientY });
    } else if (dragStartRef.current) {
      const t = tasks.find(tk => tk.id === dragStartRef.current!.taskId);
      if (t) {
        setDragTask({ id: t.id, name: t.name, status: t.status });
        setDragPos({ x: e.clientX, y: e.clientY });
      }
    }
  }, [dragTask, tasks]);

  const handlePointerUp = useCallback((e: React.PointerEvent | PointerEvent) => {
    if (!dragStartRef.current) {
      setDragTask(null);
      setDragPos(null);
      dragStartRef.current = null;
      setIsDragging(false);
      return;
    }
    if (dragTask && dragPos && gridRef.current && onUpdateTaskDueDate) {
      const rect = gridRef.current.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const relY = e.clientY - rect.top;

      if (viewMode === 'week') {
        // Determine column (day) from x position
        const colWidth = rect.width / 7;
        const colIndex = Math.max(0, Math.min(6, Math.floor(relX / colWidth)));
        const weekStart = getWeekStart(cursor);
        const targetDay = addDays(getDateStr(weekStart), colIndex);
        const newY = relY - 36; // subtract header height
        const hourIndex = Math.max(0, Math.min(15, Math.floor(newY / CELL_HEIGHT)));
        const newHour = HOUR_START + hourIndex;
        const newDate = new Date(targetDay);
        newDate.setHours(newHour, 0, 0, 0);
        onUpdateTaskDueDate(dragTask.id, newDate.toISOString());
      } else if (viewMode === 'day') {
        // Same day, different time
        const newY = relY - 36;
        const hourIndex = Math.max(0, Math.min(15, Math.floor(newY / CELL_HEIGHT)));
        const newHour = HOUR_START + hourIndex;
        const newDate = new Date(cursor);
        newDate.setHours(newHour, 0, 0, 0);
        onUpdateTaskDueDate(dragTask.id, newDate.toISOString());
      }
    }
    setDragTask(null);
    setDragPos(null);
    dragStartRef.current = null;
    setIsDragging(false);
  }, [dragTask, dragPos, viewMode, cursor, onUpdateTaskDueDate]);

  useEffect(() => {
    if (!isDragging) return;
    const onMove = (e: PointerEvent) => handlePointerMove(e);
    const onUp = (e: PointerEvent) => handlePointerUp(e);
    // A touch gesture claimed by the OS scroll cancels the pointer — abort
    // the drag cleanly instead of leaving a stuck overlay.
    const onCancel = () => {
      setDragTask(null);
      setDragPos(null);
      dragStartRef.current = null;
      setIsDragging(false);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [isDragging, handlePointerMove, handlePointerUp]);

  function handlePillPointerDown(e: React.PointerEvent, task: Task) {
    e.stopPropagation();
    // Mouse-only drags become pointer drags (audit H-25). preventDefault
    // stops text selection; touch-action: none on the pill keeps the browser
    // from hijacking the gesture for scrolling.
    e.preventDefault();
    dragStartRef.current = { taskId: task.id, mouseX: e.clientX, mouseY: e.clientY };
    setIsDragging(true);
  }

  // Navigation helpers
  function getNavLabel(): string {
    if (viewMode === 'month') {
      return cursor.toLocaleDateString('en-US', { month: isMobile ? 'short' : 'long', year: 'numeric' });
    }
    if (viewMode === 'week') {
      const ws = getWeekStart(cursor);
      const we = addDays(getDateStr(ws), 6);
      if (ws.getMonth() === we.getMonth()) {
        return `${ws.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${we.getDate()}, ${we.getFullYear()}`;
      }
      return `${ws.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${we.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
    }
    // day
    return cursor.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  }

  function handlePrev() {
    if (viewMode === 'month') {
      setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1));
    } else if (viewMode === 'week') {
      const d = new Date(cursor);
      d.setDate(d.getDate() - 7);
      setCursor(d);
    } else {
      const d = new Date(cursor);
      d.setDate(d.getDate() - 1);
      setCursor(d);
    }
  }

  function handleNext() {
    if (viewMode === 'month') {
      setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1));
    } else if (viewMode === 'week') {
      const d = new Date(cursor);
      d.setDate(d.getDate() + 7);
      setCursor(d);
    } else {
      const d = new Date(cursor);
      d.setDate(d.getDate() + 1);
      setCursor(d);
    }
  }

  function handleToday() {
    if (viewMode === 'month') {
      setCursor(new Date(TODAY.getFullYear(), TODAY.getMonth(), 1));
    } else {
      setCursor(new Date(TODAY));
    }
  }

  // View mode toggle button
  // On mobile the agenda list replaces the grid views, so it is one more
  // mutually exclusive mode: only one pill may look selected at a time.
  const agendaActive = isMobile && mobileAgenda;
  function pillBtn(label: string, mode: 'month' | 'week' | 'day') {
    const active = !agendaActive && viewMode === mode;
    return (
      <button
        key={mode}
        type="button"
        aria-pressed={active}
        onClick={() => { setViewMode(mode); setMobileAgenda(false); }}
        className={cn(
          'cursor-pointer whitespace-nowrap rounded-lg border px-3 py-1.5 text-[11.5px]',
          active ? 'border-primary bg-primary font-bold text-primary-foreground' : 'border-border bg-card font-medium text-foreground',
        )}
      >{label}</button>
    );
  }

  // ---- MONTH VIEW (original) ----
  /**
   * Month-view task chip (audit Table 6.1: on phones this used to render
   * EMPTY text — an anonymous colour sliver whose only name came from a
   * `title` tooltip that does not exist on touch). The label is now always
   * rendered and ellipsized, and the chip is a real button so it is
   * reachable by keyboard and announced with its task name.
   */
  function MonthTaskChip({ task }: { task: Task }) {
    return (
      <button
        type="button"
        title={task.name}
        onClick={() => onOpenTask(task.id)}
        className={cn(
          'block w-full cursor-pointer overflow-hidden rounded-full border-0 text-left font-semibold leading-tight',
          isMobile ? 'px-[5px] py-0.5 text-[11px]' : 'px-[5px] py-0.5 text-[10.5px]',
          taskPillClasses(task.status),
        )}
      >{task.name}</button>
    );
  }
  const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const monthEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
  const startWeekday = monthStart.getDay();
  const daysInMonth = monthEnd.getDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(cursor.getFullYear(), cursor.getMonth(), d));

  function tasksOnDay(day: Date | null) {
    if (!day) return [];
    const dayStr = localDateString(day);
    return tasks.filter(t => {
      const start = toDateInputValue(t.start);
      if (!start) return false;
      const end = addDateOnlyDays(start, t.duration - 1);
      return dayStr >= start && dayStr <= end;
    });
  }
  const isToday = (d: Date | null) => d && d.toDateString() === TODAY.toDateString();
  const maxChips = isMobile ? 2 : 3;

  function handleQuickAdd(dateStr: string, val: string) {
    if (!val.trim() || !onQuickAdd) return;
    onQuickAdd(val.trim(), dateStr);
    setAddingOnDate(null);
  }

  function renderMonthView() {
    return (
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="grid grid-cols-7 border-b border-border">
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
            <div key={i} className={cn('text-center font-bold tracking-[0.8px] text-muted-foreground', isMobile ? 'py-2 text-[11px]' : 'py-2.5 text-[11.5px]')}>{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((day, i) => {
            const dayTasks = tasksOnDay(day);
            const dateStr = day ? localDateString(day) : '';
            return (
              <div
                key={i}
                onDoubleClick={() => day && onQuickAdd && setAddingOnDate(dateStr)}
                className={cn(
                  'overflow-hidden border-r border-b border-border',
                  isMobile ? 'min-h-[52px] p-0.5' : 'min-h-[100px] p-1.5',
                  day ? 'bg-card' : 'bg-gray-wash',
                  day && onQuickAdd ? 'cursor-pointer' : 'cursor-default',
                )}
              >
                {day && <>
                  <div className="mb-0.5 flex items-center gap-1">
                    <span className={cn('flex h-5 w-5 items-center justify-center rounded-full', isToday(day) ? 'bg-primary font-bold text-white' : 'bg-transparent font-medium text-muted-foreground', isMobile ? 'text-[11px]' : 'text-[11.5px]')}>{day.getDate()}</span>
                    {dayTasks.length === 0 && onQuickAdd && (
                      // Audit H-25: was a 16px hover-only span (opacity 0) —
                      // invisible and unreachable on touch. Now an always-
                      // visible button with a 44px target on phones.
                      <button
                        type="button"
                        aria-label={`Add task on ${day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}
                        onClick={() => setAddingOnDate(dateStr)}
                        className={cn('flex cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-ink-faint touch-manipulation hover:text-primary', isMobile ? '-ml-2.5 h-[44px] w-[44px]' : '-ml-1 h-6 w-6')}
                      ><Plus size={isMobile ? 20 : 14} /></button>
                    )}
                  </div>
                  {addingOnDate === dateStr ? (
                    <input
                      ref={addInputRef}
                      autoFocus
                      placeholder="Task name…"
                      onKeyDown={e => {
                        if (e.key === 'Enter') handleQuickAdd(dateStr, (e.target as HTMLInputElement).value);
                        if (e.key === 'Escape') setAddingOnDate(null);
                      }}
                      onBlur={() => setAddingOnDate(null)}
                      className={cn('w-full box-border rounded border border-primary text-foreground outline-none', isMobile ? 'px-2 py-1.5 text-base' : 'px-1 py-px text-[10.5px]')}
                    />
                  ) : (
                    <div className="flex flex-col gap-0.5">
                      {dayTasks.slice(0, maxChips).map(t => (
                        <MonthTaskChip key={t.id} task={t} />
                      ))}
                      {dayTasks.length > maxChips && (
                        // Audit Table 6.1: the overflow count was a dead end —
                        // a plain div with no way to see the rest of the day's
                        // tasks. It is now a button that opens a day-detail
                        // sheet listing every task on this date.
                        <button
                          type="button"
                          aria-label={`${dayTasks.length - maxChips} more tasks on ${day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}
                          onClick={() => setDetailDate(dateStr)}
                          className={cn('cursor-pointer border-0 bg-transparent p-0 text-left font-bold text-primary', isMobile ? 'text-[11px]' : 'text-[10px]')}
                        >+{dayTasks.length - maxChips}</button>
                      )}
                    </div>
                  )}
                </>}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ---- WEEK VIEW ----
  function renderWeekView() {
    const weekStart = getWeekStart(cursor);
    const days: Date[] = [];
    for (let i = 0; i < 7; i++) {
      days.push(addDays(getDateStr(weekStart), i));
    }

    // Filter tasks with dueDate
    const tasksWithDue = tasks.filter(t => t.dueDate);

    // Group tasks by day column and hour
    function getTasksForCell(day: Date, hour: number): Task[] {
      const dayStr = getDateStr(day);
      return tasksWithDue.filter(t => {
        const dd = parseDateTimeForCalendar(t.dueDate!);
        if (getDateStr(dd) !== dayStr) return false;
        const taskHour = getHourFromDate(t.dueDate!);
        return taskHour >= hour && taskHour < hour + 1;
      });
    }

    const hours: number[] = [];
    for (let h = HOUR_START; h < HOUR_END; h++) hours.push(h);

    return (
      <div
        ref={gridRef}
        className="select-none overflow-hidden rounded-xl border border-border bg-card"
      >
        {/* Header row */}
        <div className="grid h-9 grid-cols-7 border-b border-border">
          {days.map((d, i) => {
            const isTodayCol = d.toDateString() === TODAY.toDateString();
            return (
              <div key={i} className={cn('flex flex-col items-center justify-center', isTodayCol ? 'border-b-2 border-b-primary bg-amber-wash' : 'bg-card')}>
                <span className="text-[10px] leading-tight font-semibold text-muted-foreground">{DAY_NAMES_SHORT[i]}</span>
                <span className={cn('text-sm leading-tight', isTodayCol ? 'font-bold text-primary' : 'font-medium text-foreground')}>{d.getDate()}</span>
              </div>
            );
          })}
        </div>
        {/* Time grid */}
        <div className="flex flex-col">
          {hours.map(hour => (
            <div key={hour} className="grid h-12 grid-cols-7 border-b border-line-soft">
              {days.map((d, di) => {
                const isTodayCol = d.toDateString() === TODAY.toDateString();
                const cellTasks = getTasksForCell(d, hour);
                return (
                  <div key={di} className={cn('relative', di < 6 && 'border-r border-line-soft', isTodayCol ? 'bg-amber-wash' : 'bg-card')}>
                    {di === 0 && (
                      <span className="absolute -left-9 -top-2 w-8 text-right text-[10px] text-ink-faint">
                        {hour === 0 ? '12am' : hour < 12 ? `${hour}am` : hour === 12 ? '12pm' : `${hour - 12}pm`}
                      </span>
                    )}
                    {cellTasks.map((t, ti) => (
                      <div
                        key={t.id}
                        title={t.name}
                        onClick={() => onOpenTask(t.id)}
                        onPointerDown={(e) => handlePillPointerDown(e, t)}
                        className={cn(TASK_PILL_CLASSES, taskPillClasses(t.status))}
                        style={{ top: 2 + ti * 16 }} // dynamic stack offset from pill index
                      >{t.name}</div>
                    ))}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ---- DAY VIEW ----
  function renderDayView() {
    const day = cursor;
    const dayStr = getDateStr(day);
    const isTodayCol = day.toDateString() === TODAY.toDateString();

    const tasksWithDue = tasks.filter(t => t.dueDate && toDateInputValue(t.dueDate) === dayStr);

    function getTasksForHour(hour: number): Task[] {
      return tasksWithDue.filter(t => {
        const taskHour = getHourFromDate(t.dueDate!);
        return taskHour >= hour && taskHour < hour + 1;
      });
    }

    const hours: number[] = [];
    for (let h = HOUR_START; h < HOUR_END; h++) hours.push(h);

    return (
      <div
        ref={gridRef}
        className="select-none overflow-hidden rounded-xl border border-border bg-card"
      >
        {/* Header */}
        <div className={cn('px-4 py-2', isTodayCol ? 'border-b-2 border-b-primary bg-amber-wash' : 'border-b border-border bg-card')}>
          <span className={cn('text-[13.5px] font-bold', isTodayCol ? 'text-primary' : 'text-foreground')}>{day.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</span>
        </div>
        {/* Time grid */}
        <div className="flex">
          {/* Hour labels */}
          <div className="flex w-[52px] shrink-0 flex-col">
            {hours.map(hour => (
              <div key={hour} className="flex h-12 items-start justify-end pr-2 pt-0.5">
                <span className="-mt-[7px] text-[10px] text-ink-faint">
                  {hour === 0 ? '12am' : hour < 12 ? `${hour}am` : hour === 12 ? '12pm' : `${hour - 12}pm`}
                </span>
              </div>
            ))}
          </div>
          {/* Day column */}
          <div className="flex flex-1 flex-col border-l border-line-soft">
            {hours.map(hour => {
              const cellTasks = getTasksForHour(hour);
              return (
                <div key={hour} className={cn('relative h-12 border-b border-line-soft', isTodayCol ? 'bg-amber-wash' : 'bg-card')}>
                  {cellTasks.map((t, ti) => (
                    <div
                      key={t.id}
                      title={t.name}
                      onClick={() => onOpenTask(t.id)}
                      onPointerDown={(e) => handlePillPointerDown(e, t)}
                      className={cn(TASK_PILL_CLASSES, taskPillClasses(t.status))}
                      style={{ top: 2 + ti * 16 }} // dynamic stack offset from pill index
                    >{t.name}</div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <SectionHeader title="Calendar" subtitle={viewMode === 'month' ? 'Tasks plotted by their scheduled dates' : viewMode === 'week' ? 'Weekly hourly schedule' : 'Daily hourly schedule'} right={
        <div className={cn('flex min-w-0 max-w-full flex-wrap items-center', isMobile ? 'gap-1.5' : 'gap-2')}>
          {pillBtn('Month', 'month')}
          {pillBtn('Week', 'week')}
          {pillBtn('Day', 'day')}
          {isMobile && <button type="button" aria-pressed={mobileAgenda} onClick={()=>setMobileAgenda(true)} className={cn('cursor-pointer whitespace-nowrap rounded-lg border px-3 py-1.5 text-[11.5px]',mobileAgenda?'border-primary bg-primary font-bold text-primary-foreground':'border-border bg-card font-medium text-foreground')}>Agenda</button>}
          <div className="mx-0.5 h-5 w-px bg-border" />
          <button type="button" onClick={handlePrev} aria-label="Previous period" className={ICON_BTN_CLASSES}><ChevronLeft size={16} aria-hidden="true" /></button>
          <span className={cn('break-words text-center font-bold tracking-[-0.3px]', isMobile ? 'min-w-[80px] text-[11.5px]' : 'min-w-[160px] text-[13.5px]')}>{getNavLabel()}</span>
          <button type="button" onClick={handleNext} aria-label="Next period" className={ICON_BTN_CLASSES}><ChevronRight size={16} aria-hidden="true" /></button>
          <button onClick={handleToday} className={cn(ICON_BTN_CLASSES, 'w-auto px-3 text-xs font-semibold')}>Today</button>
        </div>
      } />
      {isMobile && mobileAgenda ? <div className="flex min-w-0 flex-col gap-3">
        {(() => {
          const start = viewMode==='month'?new Date(cursor.getFullYear(),cursor.getMonth(),1):viewMode==='week'?getWeekStart(cursor):cursor;
          const count = viewMode==='month'?new Date(cursor.getFullYear(),cursor.getMonth()+1,0).getDate():viewMode==='week'?7:1;
          const days = Array.from({length:count},(_,i)=>addDays(getDateStr(start),i));
          const scheduled = days.map(day=>({day,items:tasksOnDay(day)})).filter(d=>d.items.length>0);
          return scheduled.length?scheduled.map(({day,items})=><section key={getDateStr(day)} className="rounded-xl border border-border bg-card p-3 text-card-foreground"><h3 className="mb-2 text-sm font-bold">{day.toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})}</h3>{items.map(t=><button type="button" key={t.id} onClick={()=>onOpenTask(t.id)} className="mb-1 flex min-h-11 w-full flex-wrap items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-left"><span className="min-w-0 flex-1 basis-36 break-words text-sm font-semibold">{t.name}</span><span className={cn('rounded px-2 py-1 text-xs font-semibold',taskPillClasses(t.status))}>{STATUS_META[t.status].label}</span></button>)}</section>):<p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">No scheduled tasks in this period.</p>;
        })()}
        {onQuickAdd && <form onSubmit={e=>{e.preventDefault();const name=agendaTaskName.trim();if(name){onQuickAdd(name,agendaTaskDate||getDateStr(cursor));setAgendaTaskName('');}}} className="grid min-w-0 gap-2 rounded-xl border border-border bg-card p-3"><h3 className="text-sm font-bold">Add scheduled task</h3><label className="text-xs font-semibold">Task name<input required value={agendaTaskName} onChange={e=>setAgendaTaskName(e.target.value)} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-base text-foreground"/></label><label className="text-xs font-semibold">Date<input required type="date" value={agendaTaskDate||getDateStr(cursor)} onChange={e=>setAgendaTaskDate(e.target.value)} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-base text-foreground"/></label><button type="submit" disabled={!agendaTaskName.trim()} className="min-h-11 rounded-lg bg-primary text-sm font-semibold text-primary-foreground disabled:bg-muted disabled:text-muted-foreground">Add task</button></form>}
      </div> : <div className="min-w-0 max-w-full overflow-x-auto"><div className={cn(isMobile && viewMode!=='day'?'min-w-[620px]':'min-w-0')}>{viewMode === 'month' && renderMonthView()}{viewMode === 'week' && renderWeekView()}{viewMode === 'day' && renderDayView()}</div></div>}
      {viewMode === 'month' && onQuickAdd && !(isMobile && mobileAgenda) && <div className="mt-2 text-center text-[11.5px] text-muted-foreground">Double-click a date or click + to create a task</div>}
      {/* Ghost drag pill */}
      {dragTask && dragPos && (
        <div
          className={cn('pointer-events-none fixed z-[9999] truncate rounded px-[5px] py-0.5 text-[10px] font-semibold opacity-80 shadow-[0_2px_8px_rgba(0,0,0,0.15)]', taskPillClasses(dragTask.status))}
          style={{ left: dragPos.x - 40, top: dragPos.y - 10 }} // dynamic drag position
        >{dragTask.name}</div>
      )}
      {/* Day-detail sheet (audit Table 6.1): lists every task scheduled on a
          month-view date. Opened from the "+N" overflow badge; bottom sheet
          on phones, centered dialog on larger screens. */}
      <Modal
        open={detailDate !== null}
        onClose={() => setDetailDate(null)}
        label={detailDate
          ? `Tasks on ${new Date(`${detailDate}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}`
          : 'Tasks'}
        variant={isMobile ? 'bottom-sheet' : 'center'}
      >
        {detailDate && (() => {
          // Reconstruct local midnight for the stored YYYY-MM-DD string so
          // the day-range comparison in tasksOnDay stays consistent with
          // how the month grid computes it.
          const detailDay = new Date(`${detailDate}T00:00:00`);
          const detailTasks = tasksOnDay(detailDay);
          return (
            <div className="text-foreground">
              <h2 className="mt-1 mb-0.5 text-base font-bold">
                {detailDay.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
              </h2>
              <p className="mb-3.5 text-xs text-muted-foreground">
                {detailTasks.length} {detailTasks.length === 1 ? 'task' : 'tasks'} scheduled
              </p>
              {detailTasks.length === 0 ? (
                <p className="text-[13px] text-muted-foreground">No tasks on this day.</p>
              ) : (
                <div className="mb-2 flex flex-col gap-1.5">
                  {detailTasks.map(t => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => { setDetailDate(null); onOpenTask(t.id); }}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-btn border border-border bg-card px-3 py-2.5 text-left"
                    >
                      <span aria-hidden="true" className={cn('h-2.5 w-2.5 shrink-0 rounded-full', statusDotClasses(t.status))} />
                      <span className="min-w-0 flex-1 break-words text-[13.5px] font-semibold">{t.name}</span>
                      <span className="shrink-0 text-[11.5px] text-muted-foreground">{STATUS_META[t.status]?.label || t.status}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
