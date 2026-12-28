'use client';

import React, { useState, useMemo, useRef, useCallback } from 'react';
import { Plus, Repeat, Layers } from 'lucide-react';
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  type DragOverEvent,
  type DragEndEvent,
  type CollisionDetection,
  type KeyboardCoordinateGetter,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { PRIORITY_META, STATUS_META, STATUS_ORDER, getDueDateStatus, dueDateOffsetLabel, type Task, type FileItem, type Tag, type Project } from '@/features/core/model';
import { DUE_CHIP_CLASSES } from '@/features/core/model/palette';
import { loadWipLimits, saveWipLimits, type WipLimitMap } from './wipLimits';
import { Avatar, PriorityFlag, SectionHeader, FileThumbnailGrid, TaskCheckbox, TagPills, TagFilterBar, TaskContextMenu, InlineTaskName, useMemberDirectory } from '../ui';
import { useViewport } from '../../hooks/useViewport';
import { cn } from '@/lib/utils';
import { addDateOnlyDays, addDateOnlyMonths, toDateInputValue } from '@/shared/utils/date-only';

/** Status → dot/fill color, reusing the status text-token backgrounds from globals.css. */
const STATUS_DOT_CLASSES: Record<string, string> = {
  backlog: 'bg-status-backlog-fg',
  in_progress: 'bg-status-progress-fg',
  review: 'bg-status-review-fg',
  done: 'bg-status-done-fg',
};

/** Same-column reorder insertion line (static part; no dynamic values). */
const INSERT_LINE_CLASSES = 'mx-0.5 -mt-[3px] -mb-[3px] h-[2.5px] shrink-0 animate-motion-fade-in rounded-[1px] bg-blue-600';

/* Helper: compute next occurrence date for recurring badge tooltip */
function computeNextBoardDate(dateStr: string, recurrence: string): string {
  const dateOnly = toDateInputValue(dateStr);
  if (!dateOnly) return dateStr;
  switch (recurrence) {
    case 'daily': return addDateOnlyDays(dateOnly, 1);
    case 'weekly': return addDateOnlyDays(dateOnly, 7);
    case 'monthly': return addDateOnlyMonths(dateOnly, 1);
    default: return dateStr;
  }
}

/**
 * A kanban card wrapper wired into dnd-kit.
 *
 * Replaces the previous HTML5 drag attributes, which never fired on touch
 * devices and gave the card no keyboard path (audit C-08). The wrapper is:
 *   - focusable (tabIndex=0, role=button) so Tab reaches it
 *   - keyboard-draggable: Space lifts, arrows move, Space drops (the sensor
 *     is configured to start on Space only, leaving Enter to open the task)
 *   - touch-draggable: TouchSensor long-press (180ms) lifts the card
 *   - also a drop target so cards above/below resolve precise insert indexes
 * The Radix context menu wrapping it remains as a no-drag fallback.
 */
const boardCollision: CollisionDetection = args => args.pointerCoordinates ? pointerWithin(args) : rectIntersection(args);

function DroppableColumn({ columnKey, status, col, className, children }: { columnKey: string; status: string; col: Task[]; className: string; children: React.ReactNode }) {
  const { setNodeRef } = useDroppable({ id: `col:${columnKey}:${status}`, data: { status, colLength: col.length, lastTaskId: col[col.length - 1]?.id } });
  return <div ref={setNodeRef} className={className}>{children}</div>;
}

function DraggableCard({
  taskId,
  taskName,
  status,
  idx,
  isDragged,
  onOpenTask,
  padding,
  children,
}: {
  taskId: string;
  taskName: string;
  status: string;
  idx: number;
  isDragged: boolean;
  onOpenTask: (id: string) => void;
  padding: number;
  children: React.ReactNode;
}) {
  const { setNodeRef: setDragRef, attributes, listeners, transform } = useDraggable({
    id: taskId,
    data: { status, idx },
  });
  const { setNodeRef: setDropRef } = useDroppable({
    id: `card:${taskId}`,
    data: { status, idx },
  });

  // Enter opens the task (the sensor only claims Space). While a drag is
  // active the keyboard sensor owns the keys — don't double-handle.
  // dnd-kit's keyboard listener arrives via `listeners.onKeyDown`; it must
  // run, so compose it with ours instead of letting one clobber the other.
  const handleCardKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.target !== e.currentTarget) return;
      listeners?.onKeyDown?.(e);
      if (isDragged) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        onOpenTask(taskId);
      }
    },
    [listeners, isDragged, onOpenTask, taskId],
  );

  return (
    <div
      ref={el => { setDragRef(el); setDropRef(el); }}
      data-dnd-card={taskId}
      {...attributes}
      {...listeners}
      onKeyDown={handleCardKeyDown}
      // Ours win over the sensor defaults: Space (not Enter) lifts, so Enter
      // stays free for opening the task.
      tabIndex={0}
      role="button"
      aria-label={`${taskName}. Press Space to lift and arrow keys to move, then Space to drop. Press Enter to open.`}
      onClick={() => { if (!isDragged) onOpenTask(taskId); }}
      className={cn(
        // Enters with a short rise, so a card dropped in another column
        // lands visibly. Shadow, scale and tilt ease in when it is lifted.
        // Only scale/rotate/box-shadow/opacity transition: dnd-kit moves the card
        // by an inline transform that must follow the pointer with no lag.
        'animate-motion-rise-in cursor-grab rounded-xl border border-border bg-card outline-none touch-pan-y focus:border-primary',
        'transition-[scale,rotate,box-shadow,opacity] duration-(--motion-fast) ease-motion-out',
        isDragged
          ? 'relative z-20 scale-[1.03] rotate-1 cursor-grabbing opacity-95 shadow-card-lg'
          : 'shadow-card hover:shadow-card-lg',
      )}
      style={{ padding, transform: CSS.Translate.toString(transform) }} // dynamic: padding prop + dnd-kit transform
    >
      {children}
    </div>
  );
}

/*
 * Fixed-step keyboard coordinate getter. The sortable preset snaps to
 * sortable containers, which the board doesn't use — plain droppables need
 * plain deltas. 60px per keypress crosses a column in ~5 presses.
 */
const keyboardBoardCoordinates: KeyboardCoordinateGetter = (event, { currentCoordinates }) => {
  const deltas: Record<string, { x: number; y: number }> = {
    ArrowDown: { x: 0, y: 60 },
    ArrowUp: { x: 0, y: -60 },
    ArrowLeft: { x: -60, y: 0 },
    ArrowRight: { x: 60, y: 0 },
  };
  const delta = deltas[event.key];
  if (!delta) return currentCoordinates;
  event.preventDefault();
  return { x: currentCoordinates.x + delta.x, y: currentCoordinates.y + delta.y };
};

/* ------------------------------------------------------------------ */
/*  Props                                                              */
/* ------------------------------------------------------------------ */
interface BoardViewProps {
  tasks: Task[];
  files?: FileItem[];
  tags?: Tag[];
  projects?: Record<string, Project>;
  currentProjectId?: string | null;
  allTasks?: Task[];
  onOpenTask: (id: string) => void;
  onMove: (id: string, status: string) => void;
  onToggleComplete: (id: string) => void;
  onReorder: (taskId: string, anchor?: { beforeTaskId?: string | null; afterTaskId?: string | null } | null) => void;
  onQuickAdd: (name: string, status: string) => void;
  onUpdateTask?: (id: string, patch: Partial<Task>) => void;
  onRemoveTask?: (id: string) => void;
  onDuplicateTask?: (id: string) => void;
  onToggleTaskTag?: (taskId: string, tagId: string) => void;
  onMoveToProject?: (taskId: string, targetProjectId: string) => void;
  onPromoteSubtask?: (taskId: string) => void;
  onDemoteToSubtask?: (taskId: string, newParentId: string) => void;
  /* #31/#35: Recurrence & section assignment in context menu */
  onSetRecurrence?: (taskId: string, recurrence: string | undefined) => void;
}

/* ------------------------------------------------------------------ */
/*  BoardView                                                          */
/* ------------------------------------------------------------------ */
export function BoardView({
  tasks,
  files = [],
  tags = [],
  projects,
  currentProjectId,
  allTasks = [],
  onOpenTask,
  onMove,
  onToggleComplete,
  onReorder,
  onQuickAdd,
  onUpdateTask,
  onRemoveTask,
  onDuplicateTask,
  onToggleTaskTag,
  onMoveToProject,
  onPromoteSubtask,
  onDemoteToSubtask,
  onSetRecurrence,
}: BoardViewProps) {
  const { isMobile, isTablet } = useViewport();
  const stacked = isMobile || isTablet;
  // Real project member directory — used for the assignee swimlane grouping.
  const { lookup: lookupMember } = useMemberDirectory();

  /* ---------- swimlane state ---------- */
  const [swimlaneBy, setSwimlaneBy] = useState<string>('none');
  const [collapsedSwimlanes, setCollapsedSwimlanes] = useState<Set<string>>(new Set());

  /* ---------- drag state ---------- */
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragSourceCol, setDragSourceCol] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<string | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number>(-1);

  /* ---------- WIP limit state (persisted per project — audit Low) ---------- */
  const [wipLimitsByProject, setWipLimitsByProject] = useState<WipLimitMap>(() => loadWipLimits());
  const wipLimits = wipLimitsByProject[currentProjectId ?? ''] ?? {};
  const setProjectWip = useCallback(
    (updater: (prev: Record<string, number>) => Record<string, number>) => {
      const pid = currentProjectId;
      if (!pid) return;
      setWipLimitsByProject(prev => {
        const next = { ...prev, [pid]: updater(prev[pid] ?? {}) };
        saveWipLimits(next);
        return next;
      });
    },
    [currentProjectId],
  );
  const [editingWip, setEditingWip] = useState<string | null>(null);

  /* ---------- quick-add state ---------- */
  const [quickAddOpen, setQuickAddOpen] = useState<Record<string, boolean>>({});
  const quickAddRefs = useRef<Record<string, HTMLInputElement | null>>({});

  /* ---------- derived ---------- */
  const tagMap = useMemo(() => Object.fromEntries(tags.map(t => [t.id, t])), [tags]);
  const filesByTask = useMemo(() => {
    const map: Record<string, FileItem[]> = {};
    for (const f of files) {
      for (const id of new Set([...(f.linkedTaskIds ?? []), ...(f.linkedTaskId ? [f.linkedTaskId] : [])])) (map[id] ??= []).push(f);
    }
    return map;
  }, [files]);

  /* Tag filter */
  const [tagFilter, setTagFilter] = useState<Set<string>>(new Set());
  const filteredTasks = useMemo(() => {
    if (tagFilter.size === 0) return tasks;
    return tasks.filter(t => (t.tags || []).some(tagId => tagFilter.has(tagId)));
  }, [tasks, tagFilter]);

  /* ---------- swimlane groups ---------- */
  const swimlaneGroups = useMemo(() => {
    if (swimlaneBy === 'none') return null;
    const groups = new Map<string, { label: string; tasks: Task[] }>();
    filteredTasks.forEach(t => {
      let key = 'unassigned';
      let label = 'Unassigned';
      if (swimlaneBy === 'assignee') {
        const m = lookupMember(t.assignee);
        key = 'assignee:' + t.assignee;
        label = t.assignee ? m?.name ?? 'Unknown member' : 'Unassigned';
      } else if (swimlaneBy === 'priority') {
        key = 'priority:' + t.priority;
        label = PRIORITY_META[t.priority]?.label || t.priority;
      } else if (swimlaneBy === 'tag' && t.tags?.length) {
        const ids = [...new Set(t.tags)].sort();
        key = JSON.stringify(ids);
        label = ids.map(id => tagMap[id]?.name || 'Unknown tag').join(', ');
      } else {
        key = 'no-tags';
        label = 'No tags';
      }
      if (!groups.has(key)) groups.set(key, { label, tasks: [] });
      groups.get(key)!.tasks.push(t);
    });
    return groups;
  }, [swimlaneBy, filteredTasks, lookupMember, tagMap]);

  const toggleSwimlaneCollapse = useCallback((key: string) => {
    setCollapsedSwimlanes(prev => {
      const n = new Set(prev);
      if (n.has(key)) { n.delete(key); } else { n.add(key); }
      return n;
    });
  }, []);

  // True when we are doing a same-column reorder (insertion line visible)
  const isReordering = !!(dragId && overCol && dragSourceCol && overCol === dragSourceCol);

  /* ---------------------------------------------------------------- */
  /*  Drag handlers                                                     */
  /* ---------------------------------------------------------------- */

  // Per-card dragover: compute insertion index within the hovered column.
  // Uses the over target's data (cards carry {status, idx}, columns carry
  // {status, colLength}) so the precise insertion index survives; hovering a
  // card's upper/lower half resolves above/below placement.
  const handleDragOver = useCallback(
    (e: DragOverEvent) => {
      const over = e.over;
      if (!over?.data.current) { setOverCol(null); setDragOverIdx(-1); return; }
      const overStatus = (over.data.current.status as string | undefined) ?? null;
      setOverCol(overStatus);
      if (dragSourceCol && overStatus === dragSourceCol && typeof over.data.current.idx === 'number') {
        const activeRect = e.active.rect.current.translated;
        // dnd-kit doesn't give the over rect on the event; measure from DOM.
        const overNode = document.querySelector(`[data-dnd-card="${globalThis.CSS.escape(String(over.id).replace(/^card:/, ''))}"]`);
        if (activeRect && overNode) {
          const overRect = overNode.getBoundingClientRect();
          const overMid = overRect.top + overRect.height / 2;
          const activeMid = activeRect.top + activeRect.height / 2;
          setDragOverIdx(activeMid > overMid ? over.data.current.idx + 1 : over.data.current.idx);
        }
      } else {
        setDragOverIdx(-1);
      }
    },
    [dragSourceCol],
  );

  // Drop handler: dispatches either onReorder (same column) or onMove
  // (cross column) — identical semantics to the previous HTML5 drop path.
  const handleDragEnd = useCallback(
    (e: DragEndEvent) => {
      const over = e.over;
      if (dragId && over?.data.current) {
        const targetStatus = (over.data.current.status as string | undefined) ?? null;
        const targetTaskId = String(over.id).startsWith('card:') ? String(over.id).slice(5) : over.data.current.lastTaskId;
        const sourceGroup = swimlaneGroups && [...swimlaneGroups.entries()].find(([, group]) => group.tasks.some(t=>t.id===dragId))?.[0];
        const targetGroup = swimlaneGroups && [...swimlaneGroups.entries()].find(([key, group]) => String(over.id) === `col:${key}:${targetStatus}` || group.tasks.some(t=>t.id===targetTaskId))?.[0];
        if (targetStatus && (!swimlaneGroups || sourceGroup === targetGroup)) {
          if (dragSourceCol === targetStatus) {
            // Anchor-based reorder (audit H-07): the view's column index is
            // meaningless against the store's global, unfiltered array, so
            // the drop names the neighbouring CARD it lands on instead.
            // Placement is recomputed here from live rects rather than read
            // from dragover state — a fast release must not reorder against
            // a stale anchor. Ids survive any filtering/sorting; a bare
            // index never did.
            let anchor: { beforeTaskId?: string; afterTaskId?: string } | null;
            if (String(over.id).startsWith('card:')) {
              const overTaskId = String(over.id).replace(/^card:/, '');
              const activeRect = e.active.rect.current.translated;
              const overNode = document.querySelector(`[data-dnd-card="${globalThis.CSS.escape(String(over.id).replace(/^card:/, ''))}"]`);
              if (activeRect && overNode) {
                const overRect = overNode.getBoundingClientRect();
                const belowMid = (activeRect.top + activeRect.height / 2) > (overRect.top + overRect.height / 2);
                anchor = belowMid ? { afterTaskId: overTaskId } : { beforeTaskId: overTaskId };
              } else {
                anchor = { beforeTaskId: overTaskId };
              }
            } else {
              // Column body: anchor below the column's visible bottom card.
              const lastTaskId = over.data.current.lastTaskId as string | undefined;
              anchor = lastTaskId ? { afterTaskId: lastTaskId } : null;
            }
            if (anchor?.beforeTaskId !== dragId && anchor?.afterTaskId !== dragId) onReorder(dragId, anchor);
          } else {
            onMove(dragId, targetStatus);
          }
        }
      }
      setDragId(null);
      setDragSourceCol(null);
      setOverCol(null);
      setDragOverIdx(-1);
    },
    [dragId, dragSourceCol, onReorder, onMove, swimlaneGroups],
  );

  // Reset drag state on cancel (Escape during keyboard drag).
  const handleDragCancel = useCallback(() => {
    setDragId(null);
    setDragSourceCol(null);
    setOverCol(null);
    setDragOverIdx(-1);
  }, []);

  const sensors = useSensors(
    // Mouse: drag starts after 5px of movement so clicks keep working.
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // Touch: long-press lifts the card; moving scrolls are tolerated so the
    // board can still be scrolled vertically (HTML5 DnD never fired here).
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    // Keyboard: Tab to a card, Space lifts, arrows move, Space drops.
    // Activation is Space-only so Enter stays reserved for opening the task.
    useSensor(KeyboardSensor, {
      coordinateGetter: keyboardBoardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  );

  /* ---------------------------------------------------------------- */
  /*  Quick-add handlers                                               */
  /* ---------------------------------------------------------------- */
  const openQuickAdd = useCallback((status: string) => {
    setQuickAddOpen(prev => ({ ...prev, [status]: true }));
    requestAnimationFrame(() => quickAddRefs.current[status]?.focus());
  }, []);

  const handleQuickAddKeyDown = useCallback(
    (e: React.KeyboardEvent, status: string) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const input = quickAddRefs.current[status];
        const val = input?.value.trim();
        if (val) {
          onQuickAdd(val, status);
          input!.value = '';
          requestAnimationFrame(() => input?.focus());
        }
      } else if (e.key === 'Escape') {
        const input = quickAddRefs.current[status];
        if (input) input.value = '';
        setQuickAddOpen(prev => ({ ...prev, [status]: false }));
      }
    },
    [onQuickAdd],
  );

  const handleQuickAddBlur = useCallback((status: string) => {
    const input = quickAddRefs.current[status];
    if (input && !input.value.trim()) {
      setQuickAddOpen(prev => ({ ...prev, [status]: false }));
    }
  }, []);

  /* ================================================================== */
  /*  ColumnCard — extracted so it can be reused per swimlane row        */
  /* ================================================================== */
  function renderColumn(tasksToRender: Task[], status: string, columnKey: string) {
    const col = tasksToRender.filter(t => t.status === status);
    const meta = STATUS_META[status];
    const isColumnHighlighted = overCol === status;
    const showLine = isReordering && isColumnHighlighted;
    const statusCount = (allTasks.length ? allTasks : tasks).filter(t => t.status === status).length;
    const isOverWip = !!(wipLimits[status] && statusCount > wipLimits[status]);
    // Drop target for a column's empty area (below the last card). Ids are
    // unique per swimlane group because a status can render once per group.
    // `lastTaskId` anchors the drop to the column's visible bottom card so
    // the store can insert in the right place of the GLOBAL order (H-07).


    return (
      <DroppableColumn
        key={columnKey + '-' + status}
        columnKey={columnKey} status={status} col={col}
        className={cn(
          'min-h-[200px] rounded-xl p-2.5 transition-colors duration-(--motion-base) ease-motion-out',
          isColumnHighlighted && !isReordering
            ? 'border-[1.5px] border-dashed border-primary bg-accent'
            : isOverWip
              ? 'border-[1.5px] border-solid border-red bg-red-soft/20'
              : 'border-[1.5px] border-dashed border-transparent bg-background',
          isMobile ? 'w-full min-w-0' : stacked ? 'w-[280px] max-w-[320px] shrink-0' : undefined,
        )}
      >
        {/* Column header */}
        <div className="flex items-center gap-2 px-1.5 pt-1 pb-3">
          <span className={cn('h-2 w-2 rounded-[3px]', STATUS_DOT_CLASSES[status])} />
          <span className="text-[12.5px] font-bold tracking-[-0.3px]">{meta.label}</span>
          <span
            onClick={e => { e.stopPropagation(); if (editingWip === status) { setEditingWip(null); return; } setEditingWip(status); }}
            title="Click to set WIP limit"
            className={cn(
              'cursor-pointer px-1.5 py-px text-xs transition duration-150',
              (isOverWip) ? 'rounded-md bg-red-soft font-bold text-red' : 'bg-transparent font-normal text-muted-foreground',
            )}
          >{wipLimits[status] ? `${statusCount}/${wipLimits[status]}` : col.length}</span>
          {editingWip === status && (
            <input
              autoFocus type="number" min={1} defaultValue={wipLimits[status] || ''}
              onBlur={e => { const val = Number(e.target.value); if (Number.isSafeInteger(val) && val > 0) { setProjectWip(prev => ({ ...prev, [status]: val })); } else { setProjectWip(prev => { const n = { ...prev }; delete n[status]; return n; }); } setEditingWip(null); }}
              onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setEditingWip(null); } }}
              className="w-12 rounded-md border-[1.5px] border-primary px-1.5 py-0.5 text-xs outline-none shadow-[0_0_0_3px_rgba(254,128,41,0.12)]"
            />
          )}
        </div>

        {/* Cards */}
        <div className="flex flex-col gap-2">
          {col.map((t, idx) => {
            const tFiles = filesByTask[t.id] || [];
            const dueStatus = getDueDateStatus(t.dueDate, t.status);
            const isDone = t.status === 'done';
            const isDragged = dragId === t.id;
            const showLineAbove = showLine && dragOverIdx === idx;
            const showLineBelow = showLine && dragOverIdx === col.length && idx === col.length - 1;

            return (
              <React.Fragment key={t.id}>
                {showLineAbove && <div className={INSERT_LINE_CLASSES} />}

                <TaskContextMenu
                  task={t}
                  tags={tags}
                  projects={projects}
                  currentProjectId={currentProjectId}
                  allTasks={allTasks}
                  onOpenTask={onOpenTask}
                  onToggleComplete={onToggleComplete}
                  onUpdateTask={onUpdateTask || (() => {})}
                  onDeleteTask={onRemoveTask || (() => {})}
                  onDuplicateTask={onDuplicateTask}
                  onToggleTag={onToggleTaskTag}
                  onMoveToProject={onMoveToProject}
                  onPromoteSubtask={onPromoteSubtask}
                  onDemoteToSubtask={onDemoteToSubtask}
                  onSetRecurrence={onSetRecurrence}
                >
                  <DraggableCard
                    taskId={t.id}
                    taskName={t.name}
                    status={status}
                    idx={idx}
                    isDragged={isDragged}
                    onOpenTask={onOpenTask}
                    padding={isMobile ? 14 : 12}
                  >
                    <div className="flex items-start gap-2">
                      <div onClick={e => e.stopPropagation()} className="mt-px">
                        <TaskCheckbox done={isDone} onToggle={e => { e.stopPropagation(); onToggleComplete(t.id); }} size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <InlineTaskName
                          name={t.name}
                          isDone={isDone}
                          className={cn('mb-1 min-w-0 break-words', isMobile ? 'text-sm' : 'text-[13px]', isDone ? 'line-through text-muted-foreground' : 'text-foreground')}
                          onSave={(newName) => onUpdateTask?.(t.id, { name: newName })}
                          onOpenTask={() => onOpenTask(t.id)}
                        />
                        {t.description && (
                          <div className="mb-1.5 line-clamp-2 text-xs leading-snug text-muted-foreground">{t.description}</div>
                        )}
                        {t.tags && t.tags.length > 0 && (
                          <div className="mb-1.5"><TagPills tags={t.tags} tagMap={tagMap} /></div>
                        )}
                        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                          {t.recurrence && (
                            <span title={t.dueDate ? `Next: ${computeNextBoardDate(t.dueDate, t.recurrence)}` : 'Recurring task'} className="inline-flex items-center gap-[3px] rounded-full bg-teal-soft px-[7px] py-0.5 text-[10px] font-bold text-teal-deep"><Repeat size={9} />{t.recurrence}</span>
                          )}
                          {t.dueDate && dueStatus !== 'none' && (
                            <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', DUE_CHIP_CLASSES[dueStatus])}>{dueDateOffsetLabel(t.dueDate, t.status)}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {tFiles.length > 0 && (
                      <div className="mb-2 ml-[26px]"><FileThumbnailGrid files={tFiles} max={3} /></div>
                    )}

                    {/* Names truncate on one line: wrapping split "Unassigned" mid-word
                        and pushed the avatar into the priority flag on narrow columns. */}
                    <div className="ml-[26px] flex items-center justify-between gap-2">
                      <span className="shrink-0"><PriorityFlag priority={t.priority} /></span>
                      {(() => {
                        const assigneeName = lookupMember(t.assignee)?.name || (t.assignee ? 'Unknown member' : 'Unassigned');
                        return <div className="flex min-w-0 items-center gap-1.5"><span className="shrink-0"><Avatar id={t.assignee} size={22} /></span><span className="min-w-0 truncate text-xs text-foreground" title={assigneeName}>{assigneeName}</span></div>;
                      })()}
                    </div>

                    {isMobile && <label className="mt-3 block text-xs font-semibold text-muted-foreground" onClick={e=>e.stopPropagation()} onPointerDown={e=>e.stopPropagation()}>Status<select aria-label={"Status of "+t.name} className="mt-1 min-h-11 w-full rounded-lg border border-border bg-card px-2 text-base text-foreground" value={t.status} onChange={e=>onMove(t.id,e.target.value)}>{STATUS_ORDER.map(s=><option key={s} value={s}>{STATUS_META[s].label}</option>)}</select></label>}
                    <div className="ml-[26px] mt-2 flex justify-end text-xs font-semibold text-foreground">{t.progress}%</div>
                    <div className="ml-[26px] mt-2 h-1 rounded-[2px] bg-border">
                      <div className={cn('h-full rounded-[2px]', STATUS_DOT_CLASSES[status])} style={{ width: `${t.progress}%` }} // dynamic width from task progress
                      />
                    </div>
                  </DraggableCard>
                </TaskContextMenu>

                {showLineBelow && <div className={INSERT_LINE_CLASSES} />}
              </React.Fragment>
            );
          })}

          {col.length === 0 && !showLine && (
            <div className="py-4 text-center text-xs text-muted-foreground">No tasks</div>
          )}
          {col.length === 0 && showLine && dragOverIdx === 0 && <div className={INSERT_LINE_CLASSES} />}
          {showLine && dragOverIdx === col.length && col.length > 0 && <div className={INSERT_LINE_CLASSES} />}
        </div>

        {/* Quick Add is ungrouped so the new task cannot silently land in a different lane. */}
        {swimlaneBy === 'none' && <div className="mt-2">
          {quickAddOpen[status] ? (
            <input
              ref={el => { quickAddRefs.current[status] = el; }}
              onKeyDown={e => handleQuickAddKeyDown(e, status)}
              onBlur={() => handleQuickAddBlur(status)}
              placeholder="+ Add task"
              className="w-full rounded-lg border-0 bg-transparent px-2 py-1.5 text-base text-foreground shadow-none outline-none"
            />
          ) : (
            <button type="button"
              onClick={() => openQuickAdd(status)}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] text-muted-foreground"

            >
              <Plus size={14} />
              <span>Add task</span>
            </button>
          )}
        </div>}
      </DroppableColumn>
    );
  }

  /* ================================================================== */
  /*  Render                                                             */
  /* ================================================================== */
  const columnGridClasses = isMobile ? 'flex min-w-0 flex-col gap-3' : stacked
    ? 'flex gap-3 overflow-x-auto pb-2 [-webkit-overflow-scrolling:touch]'
    : 'grid grid-cols-4 gap-3.5';

  return (
    <div>
      <SectionHeader
        title="Board"
        subtitle={isMobile?'All status columns are stacked. Change status directly on any card.':(swimlaneBy === 'none' ? 'Drag cards to change status. Add a task at the bottom of any column: type a name and press Enter.' : 'Drag cards within a group to change status. Switch to No grouping to add tasks in a column.')}
        right={
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <select
              value={swimlaneBy}
              onChange={e => { setSwimlaneBy(e.target.value); setCollapsedSwimlanes(new Set()); }}
              className="cursor-pointer min-h-10 min-w-0 max-w-full rounded-lg border border-border bg-gray-wash px-2 py-[5px] text-xs text-foreground outline-none"
            >
              <option value="none">No grouping</option>
              <option value="assignee">Group by Assignee</option>
              <option value="priority">Group by Priority</option>
              <option value="tag">Group by Tag</option>
            </select>
            <TagFilterBar
              tags={tags}
              selectedTagIds={tagFilter}
              onToggleTag={id => setTagFilter(prev => { const n = new Set(prev); if (n.has(id)) { n.delete(id); } else { n.add(id); } return n; })}
              onClearAll={() => setTagFilter(new Set())}
            />
          </div>
        }
      />

      {/* Swimlane mode */}
      <DndContext
        sensors={sensors}
        collisionDetection={boardCollision}
        onDragStart={e => {
          const activeData = e.active.data.current as { status?: string } | undefined;
          setDragId(String(e.active.id));
          setDragSourceCol(activeData?.status ?? null);
        }}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
      {swimlaneGroups ? (
        <div className="flex flex-col gap-4">
          {Array.from(swimlaneGroups.entries()).map(([groupKey, group]) => {
            const groupTasks = group.tasks;
            const collapsed = collapsedSwimlanes.has(groupKey);
            return (
              <div key={groupKey}>
                <div
                  onClick={() => toggleSwimlaneCollapse(groupKey)}
                  className="flex cursor-pointer items-center gap-2 border-b border-border px-1 py-2"
                >
                  <Layers size={14} className="text-muted-foreground" />
                  <span className="text-[13px] font-bold text-foreground">{group.label}</span>
                  <span className="text-[11.5px] text-muted-foreground">({groupTasks.length})</span>
                  <span className="text-[10px] text-muted-foreground">{collapsed ? '\u25B6' : '\u25BC'}</span>
                </div>
                {!collapsed && (
                  <div className={cn(columnGridClasses, 'mt-2.5')}>
                    {STATUS_ORDER.map(status => (
                      renderColumn(groupTasks, status, groupKey)
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className={columnGridClasses}>
          {STATUS_ORDER.map(status => (
            renderColumn(filteredTasks, status, status)
          ))}
        </div>
      )}
      </DndContext>
    </div>
  );
}
