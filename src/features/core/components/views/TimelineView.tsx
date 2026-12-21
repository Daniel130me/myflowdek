'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  STATUS_META, STATUS_ORDER, TODAY, ZOOM_LEVELS,
  EPIC_PALETTE,
  offsetDays, addDays, fmtDate, fmtRange,
  getTopParent, buildParentSummary, getDirectChildren, getDescendantIds,
  type Task, type Project, type TaskStatus,
} from '@/features/core/model';
import {
  ZoomIn, ZoomOut, Filter, Rows3, LocateFixed, Diamond,
  FolderTree, Users, ChevronRight, ChevronDown, Route,
} from 'lucide-react';
import { Avatar, StatusPill, PriorityFlag, SectionHeader, ToolbarBtn, TaskCheckbox, useMemberDirectory, useProjectMembers } from '../ui';
import { EPIC_BG_CLASSES, STATUS_DOT_CLASSES, dataColorStyle, epicPaletteStyle } from '@/features/core/model/palette';
import { GridToolbar, type GridActions } from '../toolbar';
import { useViewport, MOBILE_MAX_WIDTH } from '../../hooks/useViewport';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { localDateString } from '@/shared/utils/date-only';

/* ------------------------------------------------------------------ shared class strings ------------------------------------------------------------------ */

/** Mobile task card + its recurring rows (matches the Sidebar NAV_ROW idiom). */
const MOBILE_CARD = 'cursor-pointer rounded-xl border border-border bg-card text-card-foreground px-3.5 py-3';
const MOBILE_CARD_ROW = 'mb-2 flex min-w-0 flex-wrap items-center gap-2';
const MOBILE_CARD_META = 'mb-2 flex min-w-0 flex-wrap items-center gap-2';
const MOBILE_CARD_RANGE = 'break-words text-xs text-foreground';
const MOBILE_CARD_PROGRESS = 'ml-auto text-xs font-semibold text-foreground';
const MOBILE_TRACK = 'relative h-2 rounded bg-border';
const MOBILE_FILL_SOFT = 'absolute left-0 top-0 h-full rounded bg-(--epic-bar)/20';
const MOBILE_FILL = 'absolute left-0 top-0 h-full rounded bg-(--epic-bar)';

/** Parent summary chip: epic bar wash + text (same on mobile + desktop). */
const PARENT_SUMMARY_PILL = 'shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold bg-muted text-foreground';

/** Segmented toolbar buttons (group mode / zoom levels). */
const SEGMENT_BTN_ACTIVE = 'bg-foreground text-background';
const SEGMENT_BTN_IDLE = 'bg-muted text-foreground';

/* ------------------------------------------------------------------ critical path ------------------------------------------------------------------ */

/** Compute critical path: tasks on the longest dependency chain */
function computeCriticalPath(allTasks: Task[]): Set<string> {
  const taskMap = new Map(allTasks.map(t => [t.id, t]));
  // Compute earliest end (longest path from any root to this task)
  const earliestEnd = new Map<string, number>();
  const visited = new Set<string>();

  function dfs(id: string): number {
    if (visited.has(id)) return earliestEnd.get(id) || 0;
    visited.add(id);
    const t = taskMap.get(id);
    if (!t) return 0;
    let maxDepEnd = 0;
    for (const depId of t.deps) {
      const depTask = taskMap.get(depId);
      if (depTask) {
        const depEnd = dfs(depId);
        const depFinish = depEnd + depTask.duration;
        if (depFinish > maxDepEnd) maxDepEnd = depFinish;
      }
    }
    const result = maxDepEnd + t.duration;
    earliestEnd.set(id, result);
    return result;
  }

  // Find max end time
  let maxEnd = 0;
  for (const t of allTasks) {
    const end = dfs(t.id);
    if (end > maxEnd) maxEnd = end;
  }

  // Backtrack: find tasks on the critical path
  const critical = new Set<string>();
  // Find task(s) that achieve maxEnd
  let currentEnd = maxEnd;
  while (true) {
    const candidates = allTasks.filter(t => !critical.has(t.id) && (earliestEnd.get(t.id) || 0) === currentEnd);
    if (candidates.length === 0) break;
    // Pick the first candidate
    const chosen = candidates[0];
    critical.add(chosen.id);
    // Find which dependency leads to the critical predecessor
    let maxPredEnd = 0;
    let predId: string | null = null;
    for (const depId of chosen.deps) {
      const depTask = taskMap.get(depId);
      if (depTask) {
        const depFinish = (earliestEnd.get(depId) || 0);
        if (depFinish > maxPredEnd) { maxPredEnd = depFinish; predId = depId; }
      }
    }
    if (predId) {
      currentEnd = maxPredEnd;
    } else {
      break;
    }
  }
  return critical;
}

/* ------------------------------------------------------------------ types ------------------------------------------------------------------ */

type GroupMode = 'parent' | 'assignee' | 'none';

interface ParentHeaderRow {
  kind: 'parent-header';
  task: Task;
  summary: { total: number; done: number; avgProgress: number };
  paletteIdx: number;
  collapsed: boolean;
}

interface AssigneeGroupRow {
  kind: 'assignee-group';
  assigneeId: string;
  label: string;
}

interface TaskRow {
  kind: 'task';
  task: Task;
  depth: number;
  paletteIdx: number;
}

type Row = ParentHeaderRow | AssigneeGroupRow | TaskRow;

type LayoutRow = Row & {
  top: number;
  height: number;
};

/* ------------------------------------------------------------------ component ------------------------------------------------------------------ */

export function TimelineView({ projectId, project, tasks, onOpenTask, onToggleComplete, onUpdateTask, grid }: {
  projectId: string;
  project: Project;
  tasks: Task[];
  onOpenTask: (id: string) => void;
  onToggleComplete: (id: string) => void;
  onUpdateTask?: (id: string, patch: Partial<Task>) => void;
  grid: GridActions;
}) {
  const { isMobile } = useViewport();
  // Real project members — registered into the global MemberDirectory so
  // Avatar + the assignee-grouping logic below resolve real users.
  const { members: projectMembers } = useProjectMembers(projectId);
  const { lookup } = useMemberDirectory();
  const [dayWidth, setDayWidth] = useState(() => (typeof window !== 'undefined' && window.innerWidth < MOBILE_MAX_WIDTH) ? 20 : 28);
  const [labelWidth, setLabelWidth] = useState(() => (typeof window !== 'undefined' && window.innerWidth < MOBILE_MAX_WIDTH) ? 140 : 280);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [hiddenStatuses, setHiddenStatuses] = useState<Set<string>>(new Set());
  const [groupMode, setGroupMode] = useState<GroupMode>('parent');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [showCriticalPath, setShowCriticalPath] = useState(false);

  /* Critical path computation */
  const criticalPathIds = useMemo(() => showCriticalPath ? computeCriticalPath(tasks) : new Set<string>(), [tasks, showCriticalPath]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const dragState = useRef<{ startX: number; startWidth: number } | null>(null);

  /* ---- Gantt bar drag ---- */
  const ganttDrag = useRef<{ taskId: string; mode: 'move' | 'resize-left' | 'resize-right'; startX: number; origStart: string; origDuration: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const didDrag = useRef(false);

  useEffect(() => {
    if (!isDragging) return;
    didDrag.current = false;
    const handleMove = (e: MouseEvent) => {
      const d = ganttDrag.current;
      if (!d) return;
      const dx = e.clientX - d.startX;
      const daysDelta = Math.round(dx / dayWidth);
      if (daysDelta === 0) return;
      didDrag.current = true;
      if (d.mode === 'move') {
        const newStart = addDays(d.origStart, daysDelta);
        onUpdateTask?.(d.taskId, { start: localDateString(newStart) });
      } else if (d.mode === 'resize-right') {
        const newDuration = Math.max(1, d.origDuration + daysDelta);
        onUpdateTask?.(d.taskId, { duration: newDuration });
      } else if (d.mode === 'resize-left') {
        const newStart = addDays(d.origStart, daysDelta);
        const newDuration = Math.max(1, d.origDuration - daysDelta);
        onUpdateTask?.(d.taskId, { start: localDateString(newStart), duration: newDuration });
      }
    };
    const handleUp = () => { ganttDrag.current = null; setIsDragging(false); };
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => { window.removeEventListener('mousemove', handleMove); window.removeEventListener('mouseup', handleUp); };
  }, [isDragging, dayWidth, onUpdateTask]);

  const rowHeight = isMobile ? 44 : 38;
  const groupRowHeight = 30;
  const totalDays = offsetDays(project.end, project.start) + 6;
  const days = Array.from({ length: totalDays }, (_, i) => addDays(project.start, i));
  const todayOffset = offsetDays(localDateString(TODAY), project.start);

  const visibleTasks = tasks.filter(t => !hiddenStatuses.has(t.status));

  /* -------------------------------------------------------- palette assignment (stable across filters) -------------------------------------------------------- */

  const paletteAssignment = (() => {
    const map = new Map<string, number>();
    let counter = 0;
    tasks.filter(t => !t.parentId && getDirectChildren(t.id, tasks).length > 0).forEach(root => {
      map.set(root.id, counter % EPIC_PALETTE.length);
      counter++;
    });
    return map;
  })();

  function getPaletteIdx(taskId: string): number {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return 0;
    if (paletteAssignment.has(task.id)) return paletteAssignment.get(task.id)!;
    const top = getTopParent(task, tasks);
    if (top && paletteAssignment.has(top.id)) return paletteAssignment.get(top.id)!;
    return 0;
  }

  function getTaskDepth(taskId: string): number {
    let depth = 0;
    let current = tasks.find(t => t.id === taskId);
    const visited = new Set<string>();
    while (current?.parentId) {
      if (visited.has(current.parentId)) break;
      visited.add(current.parentId);
      depth++;
      current = tasks.find(t => t.id === current!.parentId);
    }
    return depth;
  }

  /* -------------------------------------------------------- helpers -------------------------------------------------------- */

  function jumpToToday() {
    if (scrollRef.current) scrollRef.current.scrollLeft = Math.max(0, todayOffset * dayWidth - 240);
  }

  function toggleStatus(s: string) {
    setHiddenStatuses(prev => {
      const next = new Set(prev);
      if (next.has(s)) { next.delete(s); } else { next.add(s); }
      return next;
    });
  }

  function toggleSelect(id: string, e: React.SyntheticEvent) {
    e.stopPropagation();
    grid.setSelectedIds(prev => {
      const n = new Set(prev);
      if (n.has(id)) { n.delete(id); } else { n.add(id); }
      return n;
    });
  }

  function mobileSelection(task: Task) {
    return <input type="checkbox" aria-label={`Select ${task.name}`} checked={grid.selectedIds.has(task.id)} onChange={e => toggleSelect(task.id, e)} onClick={e => e.stopPropagation()} className="size-4 shrink-0 accent-primary" />;
  }

  function toggleCollapse(parentId: string) {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(parentId)) { next.delete(parentId); } else { next.add(parentId); }
      return next;
    });
  }

  function startResize(e: React.MouseEvent) {
    dragState.current = { startX: e.clientX, startWidth: labelWidth };
    window.addEventListener('mousemove', onResizeMove);
    window.addEventListener('mouseup', onResizeUp);
  }
  function onResizeMove(e: MouseEvent) {
    if (!dragState.current) return;
    const delta = e.clientX - dragState.current.startX;
    setLabelWidth(Math.min(440, Math.max(160, dragState.current.startWidth + delta)));
  }
  function onResizeUp() {
    dragState.current = null;
    window.removeEventListener('mousemove', onResizeMove);
    window.removeEventListener('mouseup', onResizeUp);
  }

  /* -------------------------------------------------------- build rows -------------------------------------------------------- */

  const builtRows = (() => {
    const rows: Row[] = [];
    const visibleIds = new Set(visibleTasks.map(t => t.id));

    if (groupMode === 'parent') {
      // Children map from visible tasks only
      const childrenOf = new Map<string, Task[]>();
      visibleTasks.forEach(t => {
        if (t.parentId && visibleIds.has(t.parentId)) {
          const arr = childrenOf.get(t.parentId) || [];
          arr.push(t);
          childrenOf.set(t.parentId, arr);
        }
      });

      // Roots: visible tasks with no visible parent
      const roots = visibleTasks.filter(t => !t.parentId || !visibleIds.has(t.parentId));

      const addTask = (task: Task, depth: number) => {
        const children = childrenOf.get(task.id);
        if (children && children.length > 0) {
          const collapsed = collapsedGroups.has(task.id);
          const summary = buildParentSummary(task.id, visibleTasks);
          const pIdx = paletteAssignment.has(task.id)
            ? paletteAssignment.get(task.id)!
            : getPaletteIdx(task.id);
          rows.push({ kind: 'parent-header', task, summary, paletteIdx: pIdx, collapsed });
          if (!collapsed) {
            children.forEach(c => addTask(c, depth + 1));
          }
        } else {
          rows.push({ kind: 'task', task, depth, paletteIdx: getPaletteIdx(task.id) });
        }
      };

      roots.forEach(r => addTask(r, 0));

    } else if (groupMode === 'assignee') {
      // Group by assignee using real project members (falling back to the
      // global directory so any task whose assignee isn't a current
      // project member still shows up under a labelled group).
      const seen = new Set<string>();
      // First, project members (ordered)…
      projectMembers.forEach(m => {
        const mine = visibleTasks.filter(t => t.assignee === m.id);
        if (!mine.length) return;
        seen.add(m.id);
        rows.push({ kind: 'assignee-group', assigneeId: m.id, label: m.name });
        mine.forEach(t => rows.push({ kind: 'task', task: t, depth: 0, paletteIdx: getPaletteIdx(t.id) }));
      });
      // …then any remaining assignees that have tasks but aren't in the
      // project members list (e.g. a former member who still owns tasks).
      visibleTasks.forEach(t => {
        if (seen.has(t.assignee)) return;
        seen.add(t.assignee);
        const info = lookup(t.assignee);
        const mine = visibleTasks.filter(x => x.assignee === t.assignee);
        if (!mine.length) return;
        rows.push({ kind: 'assignee-group', assigneeId: t.assignee, label: info?.name ?? 'Unassigned' });
        mine.forEach(x => rows.push({ kind: 'task', task: x, depth: 0, paletteIdx: getPaletteIdx(x.id) }));
      });

    } else {
      // none – flat list with tree-depth indentation
      visibleTasks.forEach(t => {
        rows.push({ kind: 'task', task: t, depth: getTaskDepth(t.id), paletteIdx: getPaletteIdx(t.id) });
      });
    }

    return rows;
  })();

  /* -------------------------------------------------------- layout -------------------------------------------------------- */

  const rowsWithLayout: LayoutRow[] = (() => {
    let top = 0;
    return builtRows.map(r => {
      const height = r.kind === 'assignee-group' ? groupRowHeight : rowHeight;
      const lr: LayoutRow = { ...r, top, height } as LayoutRow;
      top += height;
      return lr;
    });
  })();

  const gridHeight = rowsWithLayout.reduce((sum, r) => sum + r.height, 0);

  const taskTop: Record<string, { top: number; height: number }> = {};
  rowsWithLayout.forEach(r => {
    if (r.kind === 'task') {
      taskTop[r.task.id] = { top: r.top, height: r.height };
    }
  });

  // Set of task IDs that are rendered (for dep line filtering)
  const renderedTaskIds = new Set<string>();
  rowsWithLayout.forEach(r => { if (r.kind === 'task') renderedTaskIds.add(r.task.id); });

  // Dependency lines
  const deps: { px: number; py: number; cx: number; cy: number; id: string }[] = [];
  visibleTasks.forEach(t => {
    t.deps.forEach(depId => {
      if (!renderedTaskIds.has(t.id) || !renderedTaskIds.has(depId)) return;
      const parent = visibleTasks.find(p => p.id === depId);
      const pRow = parent && taskTop[parent.id];
      const cRow = taskTop[t.id];
      if (!pRow || !cRow) return;
      const px = offsetDays(parent.start, project.start) * dayWidth + parent.duration * dayWidth;
      const py = pRow.top + pRow.height / 2;
      const cx = offsetDays(t.start, project.start) * dayWidth;
      const cy = cRow.top + cRow.height / 2;
      deps.push({ px, py, cx, cy, id: `${depId}-${t.id}` });
    });
  });

  /* -------------------------------------------------------- summary bar range helper -------------------------------------------------------- */

  function getSummaryRange(parentTaskId: string): { left: number; width: number } {
    const descIds = new Set([parentTaskId, ...getDescendantIds(parentTaskId, visibleTasks)]);
    const relevant = visibleTasks.filter(t => descIds.has(t.id));
    if (relevant.length === 0) return { left: 0, width: 10 };
    const minStart = Math.min(...relevant.map(t => offsetDays(t.start, project.start)));
    const maxEnd = Math.max(...relevant.map(t => offsetDays(t.start, project.start) + t.duration));
    return { left: minStart * dayWidth, width: Math.max((maxEnd - minStart) * dayWidth - 4, 10) };
  }

  /* -------------------------------------------------------- group mode buttons config -------------------------------------------------------- */

  const groupButtons: { mode: GroupMode; icon: React.FC<{ size?: number }> ; label: string }[] = [
    { mode: 'parent', icon: FolderTree, label: 'Parent' },
    { mode: 'assignee', icon: Users, label: 'Assignee' },
    { mode: 'none', icon: Rows3, label: 'Flat' },
  ];

  /* ======================================================== MOBILE VIEW ======================================================== */

  if (isMobile) {
    // Build mobile groups
    const mobileGroups = (() => {
      if (groupMode === 'parent') {
        const groups: { parentId: string; parentTask: Task; children: Task[]; summary: ReturnType<typeof buildParentSummary>; pIdx: number }[] = [];
        const visibleIds = new Set(visibleTasks.map(t => t.id));
        const childrenOf = new Map<string, Task[]>();
        visibleTasks.forEach(t => {
          if (t.parentId && visibleIds.has(t.parentId)) {
            const arr = childrenOf.get(t.parentId) || [];
            arr.push(t);
            childrenOf.set(t.parentId, arr);
          }
        });
        const roots = visibleTasks.filter(t => !t.parentId || !visibleIds.has(t.parentId));
        const added = new Set<string>();
        roots.forEach(r => {
          const children = childrenOf.get(r.id);
          if (children && children.length > 0) {
            added.add(r.id);
            children.forEach(c => added.add(c.id));
            groups.push({
              parentId: r.id,
              parentTask: r,
              children,
              summary: buildParentSummary(r.id, visibleTasks),
              pIdx: paletteAssignment.has(r.id) ? paletteAssignment.get(r.id)! : getPaletteIdx(r.id),
            });
          }
        });
        const orphans = visibleTasks.filter(t => !added.has(t.id));
        return { groups, orphans, childrenOf };
      }
      return { groups: [], orphans: visibleTasks, childrenOf: new Map<string, Task[]>() };
    })();

    const mobileAssigneeGroups = (() => {
      if (groupMode === 'assignee') {
        const groups: { memberId: string; name: string; items: Task[] }[] = [];
        const seen = new Set<string>();
        projectMembers.forEach(m => {
          const mine = visibleTasks.filter(t => t.assignee === m.id);
          if (mine.length) {
            seen.add(m.id);
            groups.push({ memberId: m.id, name: m.name, items: mine });
          }
        });
        // Catch any remaining assignees not in the project members list.
        visibleTasks.forEach(t => {
          if (seen.has(t.assignee)) return;
          seen.add(t.assignee);
          const mine = visibleTasks.filter(x => x.assignee === t.assignee);
          if (!mine.length) return;
          const info = lookup(t.assignee);
          groups.push({ memberId: t.assignee, name: info?.name ?? 'Unassigned', items: mine });
        });
        return groups;
      }
      return [];
    })();

    return (
      <div>
        <GridToolbar projectId={projectId} tasks={tasks} grid={grid} members={projectMembers} />
        <SectionHeader title="Timeline" subtitle="Tap a task to view details" />

        {/* Group mode selector */}
        <div className="mb-3 flex flex-wrap rounded-btn border border-border">
          {groupButtons.map(btn => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.mode}
                onClick={() => setGroupMode(btn.mode)}
                className={cn(
                  'flex flex-1 cursor-pointer items-center justify-center gap-[5px] border-0 px-1.5 py-2 text-[11.5px] font-semibold',
                  groupMode === btn.mode ? SEGMENT_BTN_ACTIVE : SEGMENT_BTN_IDLE,
                )}
              >
                <Icon size={13} />
                {btn.label}
              </button>
            );
          })}
        </div>

        {/* Parent mode */}
        {groupMode === 'parent' && mobileGroups.groups.map(g => {
          const collapsed = collapsedGroups.has(g.parentId);
          return (
            <div key={g.parentId} className="mb-3">
              <div
                onClick={() => toggleCollapse(g.parentId)}
                style={epicPaletteStyle(EPIC_PALETTE[g.pIdx])}
                className={cn('flex cursor-pointer items-center gap-2 rounded-btn px-3 py-2', collapsed ? 'mb-0' : 'mb-1.5', 'bg-muted border border-border')}
              >
                {collapsed
                  ? <ChevronRight size={14} className="shrink-0 text-foreground" />
                  : <ChevronDown size={14} className="shrink-0 text-foreground" />
                }
                <span className="flex-1 break-words text-[13px] font-bold text-foreground">{g.parentTask.name}</span>
                <span className={PARENT_SUMMARY_PILL}>
                  {g.summary.done}/{g.summary.total} · {g.summary.avgProgress}%
                </span>
              </div>
              {!collapsed && g.children.map(child => {
                const meta = STATUS_META[child.status];
                const barRight = offsetDays(project.end, project.start);
                const barLeft = offsetDays(child.start, project.start);
                const barW = barRight > 0 ? ((child.duration / barRight) * 100) : 20;
                const barS = barRight > 0 ? ((barLeft / barRight) * 100) : 0;
                return (
                  <div
                    key={child.id}
                    onClick={() => onOpenTask(child.id)}
                    style={epicPaletteStyle(EPIC_PALETTE[g.pIdx])}
                    className={cn(MOBILE_CARD, 'mb-1.5 ml-1')}
                  >
                    <div className={MOBILE_CARD_ROW}>
                      {mobileSelection(child)}
                      <TaskCheckbox done={child.status === 'done'} onToggle={e => { e.stopPropagation(); onToggleComplete(child.id); }} size={18} />
                      <Avatar id={child.assignee} size={22} />
                      <span className={cn('min-w-0 flex-1 break-words text-[13.5px] font-semibold', child.status === 'done' ? 'text-muted-foreground line-through' : 'text-foreground')}>{child.name}</span>
                      <PriorityFlag priority={child.priority} />
                    </div>
                    <div className={MOBILE_CARD_META}>
                      <span className={MOBILE_CARD_RANGE}>{fmtRange(child.start, child.duration)}</span>
                      <StatusPill status={child.status} />
                      <span className={MOBILE_CARD_PROGRESS}>{child.progress}%</span>
                    </div>
                    <div className={MOBILE_TRACK}>
                      {/* dynamic value from data */}
                      <div className={MOBILE_FILL_SOFT} style={{ left: `${Math.min(barS, 95)}%`, width: `${Math.min(barW, 100 - barS)}%` }} />
                      <div className={MOBILE_FILL} style={{ left: `${Math.min(barS, 95)}%`, width: `${Math.min(barW, 100 - barS) * (child.progress / 100)}%` /* dynamic: computed from dates */ }} />
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}

        {/* Orphan tasks in parent mode (root tasks without children) */}
        {groupMode === 'parent' && mobileGroups.orphans.map(t => {
          const meta = STATUS_META[t.status];
          const barRight = offsetDays(project.end, project.start);
          const barLeft = offsetDays(t.start, project.start);
          const barW = barRight > 0 ? ((t.duration / barRight) * 100) : 20;
          const barS = barRight > 0 ? ((barLeft / barRight) * 100) : 0;
          return (
            <div
              key={t.id}
              onClick={() => onOpenTask(t.id)}
              style={epicPaletteStyle(EPIC_PALETTE[getPaletteIdx(t.id)])}
              className={cn(MOBILE_CARD, 'mb-2')}
            >
              <div className={MOBILE_CARD_ROW}>
                {mobileSelection(t)}
                <TaskCheckbox done={t.status === 'done'} onToggle={e => { e.stopPropagation(); onToggleComplete(t.id); }} size={18} />
                <Avatar id={t.assignee} size={22} />
                <span className={cn('min-w-0 flex-1 break-words text-[13.5px] font-semibold', t.status === 'done' ? 'text-muted-foreground line-through' : 'text-foreground')}>{t.name}</span>
                <PriorityFlag priority={t.priority} />
              </div>
              <div className={MOBILE_CARD_META}>
                <span className={MOBILE_CARD_RANGE}>{fmtRange(t.start, t.duration)}</span>
                <StatusPill status={t.status} />
                <span className={MOBILE_CARD_PROGRESS}>{t.progress}%</span>
              </div>
              <div className={MOBILE_TRACK}>
                {/* dynamic value from data */}
                <div className={MOBILE_FILL_SOFT} style={{ left: `${Math.min(barS, 95)}%`, width: `${Math.min(barW, 100 - barS)}%` }} />
                <div className={MOBILE_FILL} style={{ left: `${Math.min(barS, 95)}%`, width: `${Math.min(barW, 100 - barS) * (t.progress / 100)}%` /* dynamic: computed from dates */ }} />
              </div>
            </div>
          );
        })}

        {/* Assignee mode */}
        {groupMode === 'assignee' && mobileAssigneeGroups.map(g => (
          <div key={g.memberId} className="mb-3">
            <div className="mb-1.5 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.8px] text-muted-foreground">{g.name}</div>
            {g.items.map(t => {
              const meta = STATUS_META[t.status];
              const barRight = offsetDays(project.end, project.start);
              const barLeft = offsetDays(t.start, project.start);
              const barW = barRight > 0 ? ((t.duration / barRight) * 100) : 20;
              const barS = barRight > 0 ? ((barLeft / barRight) * 100) : 0;
              return (
                <div
                  key={t.id}
                  onClick={() => onOpenTask(t.id)}
                  style={epicPaletteStyle(EPIC_PALETTE[getPaletteIdx(t.id)])}
                  className={cn(MOBILE_CARD, 'mb-1.5')}
                >
                  <div className={MOBILE_CARD_ROW}>
                    {mobileSelection(t)}
                <TaskCheckbox done={t.status === 'done'} onToggle={e => { e.stopPropagation(); onToggleComplete(t.id); }} size={18} />
                    <span className={cn('min-w-0 flex-1 break-words text-[13.5px] font-semibold', t.status === 'done' ? 'text-muted-foreground line-through' : 'text-foreground')}>{t.name}</span>
                    <PriorityFlag priority={t.priority} />
                  </div>
                  <div className={MOBILE_CARD_META}>
                    <span className={MOBILE_CARD_RANGE}>{fmtRange(t.start, t.duration)}</span>
                    <StatusPill status={t.status} />
                    <span className={MOBILE_CARD_PROGRESS}>{t.progress}%</span>
                  </div>
                  <div className={MOBILE_TRACK}>
                    {/* dynamic value from data */}
                    <div className={MOBILE_FILL_SOFT} style={{ left: `${Math.min(barS, 95)}%`, width: `${Math.min(barW, 100 - barS)}%` }} />
                    <div className={MOBILE_FILL} style={{ left: `${Math.min(barS, 95)}%`, width: `${Math.min(barW, 100 - barS) * (t.progress / 100)}%` /* dynamic: computed from dates */ }} />
                  </div>
                </div>
              );
            })}
          </div>
        ))}

        {/* None mode */}
        {groupMode === 'none' && visibleTasks.map(t => {
          const meta = STATUS_META[t.status];
          const barRight = offsetDays(project.end, project.start);
          const barLeft = offsetDays(t.start, project.start);
          const barW = barRight > 0 ? ((t.duration / barRight) * 100) : 20;
          const barS = barRight > 0 ? ((barLeft / barRight) * 100) : 0;
          return (
            <div
              key={t.id}
              onClick={() => onOpenTask(t.id)}
              style={epicPaletteStyle(EPIC_PALETTE[getPaletteIdx(t.id)])}
              className={cn(MOBILE_CARD, 'mb-2')}
            >
              <div className={MOBILE_CARD_ROW}>
                {mobileSelection(t)}
                <TaskCheckbox done={t.status === 'done'} onToggle={e => { e.stopPropagation(); onToggleComplete(t.id); }} size={18} />
                <Avatar id={t.assignee} size={22} />
                <span className="min-w-0 flex-1 break-words text-[13.5px] font-semibold text-foreground">{t.name}</span>
                <PriorityFlag priority={t.priority} />
              </div>
              <div className={MOBILE_CARD_META}>
                <span className={MOBILE_CARD_RANGE}>{fmtRange(t.start, t.duration)}</span>
                <StatusPill status={t.status} />
                <span className={MOBILE_CARD_PROGRESS}>{t.progress}%</span>
              </div>
              <div className={MOBILE_TRACK}>
                {/* dynamic value from data */}
                <div className={MOBILE_FILL_SOFT} style={{ left: `${Math.min(barS, 95)}%`, width: `${Math.min(barW, 100 - barS)}%` }} />
                <div className={MOBILE_FILL} style={{ left: `${Math.min(barS, 95)}%`, width: `${Math.min(barW, 100 - barS) * (t.progress / 100)}%` /* dynamic: computed from dates */ }} />
              </div>
            </div>
          );
        })}

        {visibleTasks.length === 0 && (
          <div className="p-6 text-center text-[13px] text-muted-foreground">No tasks match your filter.</div>
        )}
      </div>
    );
  }

  /* ======================================================== DESKTOP GANTT VIEW ======================================================== */

  return (
    <div>
      <GridToolbar projectId={projectId} tasks={tasks} grid={grid} members={projectMembers} />
      <SectionHeader title="Timeline" subtitle="Click a bar to view or edit task details · lines show dependencies" />

      {/* Toolbar */}
      <div className="mb-2.5 flex flex-wrap items-center gap-2 rounded-btn border border-border bg-card p-2">
        {/* Group mode buttons */}
        <div className="flex shrink-0 overflow-hidden rounded-btn border border-border">
          {groupButtons.map(btn => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.mode}
                onClick={() => setGroupMode(btn.mode)}
                className={cn(
                  'flex cursor-pointer items-center gap-[5px] border-0 px-[11px] py-1.5 text-xs font-semibold',
                  groupMode === btn.mode ? SEGMENT_BTN_ACTIVE : SEGMENT_BTN_IDLE,
                )}
              >
                <Icon size={13} />
                {btn.label}
              </button>
            );
          })}
        </div>

        {/* Zoom levels */}
        <div className="flex shrink-0 overflow-hidden rounded-btn border border-border">
          {ZOOM_LEVELS.map(z => (
            <button
              key={z.label}
              onClick={() => setDayWidth(z.width)}
              className={cn(
                'cursor-pointer border-0 px-[11px] py-1.5 text-xs font-semibold',
                dayWidth === z.width ? SEGMENT_BTN_ACTIVE : SEGMENT_BTN_IDLE,
              )}
            >
              {z.label}
            </button>
          ))}
        </div>

        {/* Zoom in/out */}
        <div className="flex shrink-0 items-center gap-2">
          <ToolbarBtn icon={ZoomOut} onClick={() => setDayWidth(w => Math.max(10, w - 4))} title="Zoom out" />
          <ToolbarBtn icon={ZoomIn} onClick={() => setDayWidth(w => Math.min(56, w + 4))} title="Zoom in" />
        </div>

        <div className="mx-0.5 h-[22px] w-px shrink-0 bg-border" />

        <ToolbarBtn icon={LocateFixed} label="Today" onClick={jumpToToday} title="Jump to today" />

        {/* Filter: Radix popover keeps it on screen and closes on Escape or an outside click. */}
        <Popover open={filterMenuOpen} onOpenChange={setFilterMenuOpen}>
          <PopoverTrigger asChild>
            <ToolbarBtn
              icon={Filter}
              label={`Filter${hiddenStatuses.size ? ` (${STATUS_ORDER.length - hiddenStatuses.size})` : ''}`}
              active={filterMenuOpen}
              className="shrink-0"
            />
          </PopoverTrigger>
          <PopoverContent className="w-[180px] p-2">
            {STATUS_ORDER.map(s => (
              <label key={s} className="flex cursor-pointer items-center gap-2 px-1 py-1.5 text-[12.5px]">
                <input type="checkbox" checked={!hiddenStatuses.has(s)} onChange={() => toggleStatus(s)} />
                {/* Status legend dot — token-backed class map. */}
                <span className={cn('h-2 w-2 rounded-[2px]', STATUS_DOT_CLASSES[s as TaskStatus])} />
                {STATUS_META[s].label}
              </label>
            ))}
          </PopoverContent>
        </Popover>

        <ToolbarBtn icon={Route} label="Critical Path" onClick={() => setShowCriticalPath(o => !o)} active={showCriticalPath} title="Highlight the longest dependency chain" />

        <span className="ml-auto whitespace-nowrap text-[11.5px] text-muted-foreground">Drag the divider to resize the task column →</span>
      </div>

      {/* Gantt chart container */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex">

          {/* ---- Left: Labels ---- */}
          <div /* dynamic value from drag state */ style={{ width: labelWidth }} className="relative shrink-0 border-r border-border">
            {/* Header */}
            <div className="flex h-[52px] items-center border-b border-border px-3.5 text-xs font-bold tracking-[0.8px] text-muted-foreground">TASK</div>

            {/* Rows */}
            {rowsWithLayout.map(r => {
              if (r.kind === 'assignee-group') {
                return (
                  <div key={`ag-${r.assigneeId}`} style={{ height: r.height } /* dynamic value from data */} className="flex items-center border-b border-border bg-gray-wash px-3.5 text-[11px] font-bold uppercase tracking-[0.8px] text-muted-foreground">{r.label}</div>
                );
              }

              if (r.kind === 'parent-header') {
                const pal = EPIC_PALETTE[r.paletteIdx];
                const ChevronIcon = r.collapsed ? ChevronRight : ChevronDown;
                return (
                  <div key={`ph-${r.task.id}`} style={{ height: r.height, ...epicPaletteStyle(pal) } /* dynamic value from data */} className="flex cursor-pointer items-center gap-[7px] border-b border-border px-3.5" onClick={() => toggleCollapse(r.task.id)}>
                    <ChevronIcon size={14} className="shrink-0 text-foreground" />
                    <input
                      type="checkbox"
                      checked={grid.selectedIds.has(r.task.id)}
                      onChange={e => toggleSelect(r.task.id, e)}
                      onClick={e => e.stopPropagation()}
                      className="shrink-0 accent-primary"
                    />
                    {r.task.milestone && <Diamond size={11} className="shrink-0 fill-primary text-primary" />}
                    <Avatar id={r.task.assignee} size={20} />
                    <span className="min-w-0 flex-1 truncate font-bold">{r.task.name}</span>
                    <span className={PARENT_SUMMARY_PILL}>{r.summary.done}/{r.summary.total} · {r.summary.avgProgress}%</span>
                  </div>
                );
              }

              // kind === 'task'
              const t = r.task;
              const depth = r.depth;
              const pal = EPIC_PALETTE[r.paletteIdx];
              return (
                <div
                  key={t.id}
                  onClick={() => onOpenTask(t.id)}
                  onMouseEnter={() => setHoverId(t.id)}
                  onMouseLeave={() => setHoverId(null)}
                  /* dynamic value from data */
                  style={{ height: r.height, paddingLeft: 14 + depth * 16, ...epicPaletteStyle(pal) }}
                  className={cn(
                    'flex cursor-pointer items-center gap-[7px] border-b border-border text-[12.5px]',
                    grid.selectedIds.has(t.id) ? 'bg-accent' : hoverId === t.id ? 'bg-background' : 'bg-transparent',
                  )}
                >
                  <TaskCheckbox done={t.status === 'done'} onToggle={e => { e.stopPropagation(); onToggleComplete(t.id); }} size={16} />
                  <input
                    type="checkbox"
                    checked={grid.selectedIds.has(t.id)}
                    onChange={e => toggleSelect(t.id, e)}
                    onClick={e => e.stopPropagation()}
                    className="shrink-0 accent-primary"
                  />
                  <span className="h-1.5 w-1.5 shrink-0 rounded-[2px] bg-(--epic-bar)" />
                  {t.milestone && <Diamond size={11} className="shrink-0 fill-primary text-primary" />}
                  <Avatar id={t.assignee} size={20} />
                  <span className={cn('truncate', t.bold ? 'font-extrabold' : 'font-normal', t.status === 'done' ? 'text-muted-foreground line-through' : 'text-foreground')}>{t.name}</span>
                </div>
              );
            })}

            {/* Resize handle */}
            <div
              onMouseDown={startResize}
              className="absolute right-[-3px] top-0 z-[5] h-full w-1.5 cursor-col-resize"
            />
          </div>

          {/* ---- Right: Gantt chart ---- */}
          <div ref={scrollRef} className="flex-1 overflow-x-auto">
            <div style={{ width: totalDays * dayWidth } /* dynamic value from data */} className="relative">
              {/* Date header */}
              <div className="flex h-[52px] border-b border-border">
                {days.map((d, i) => (
                  <div key={i} style={{ width: dayWidth } /* dynamic value from data */} className={cn(
                    'flex shrink-0 flex-col justify-center text-center text-muted-foreground',
                    'text-[10.5px]',
                    [0, 6].includes(d.getDay()) ? 'bg-gray-wash' : 'bg-transparent',
                    d.getDate() === 1 ? 'border-l border-border' : 'border-l-0',
                  )}>
                    {(i === 0 || d.getDate() === 1) && (
                      <div className="text-[10.5px] font-bold text-foreground">{d.toLocaleDateString('en-US', { month: 'short' })}</div>
                    )}
                    {dayWidth >= 20 && <div>{d.getDate()}</div>}
                  </div>
                ))}
              </div>

              {/* Chart body */}
              <div style={{ height: gridHeight } /* dynamic value from data */} className="relative">
                {/* Row backgrounds */}
                {rowsWithLayout.map(r => {
                  return (
                    <div
                      key={r.kind === 'parent-header' ? `bg-${r.task.id}` : r.kind === 'assignee-group' ? `bg-ag-${r.assigneeId}` : `bg-${r.task.id}`}
                      /* dynamic value from data */
                      style={{ top: r.top, height: r.height, ...epicPaletteStyle(r.kind === 'parent-header' ? EPIC_PALETTE[r.paletteIdx] : undefined) }}
                      className={cn(
                        'absolute left-0 right-0 border-b border-border',
                        r.kind === 'parent-header' ? EPIC_BG_CLASSES : r.kind === 'assignee-group' ? 'bg-gray-wash' : 'bg-transparent',
                      )}
                    />
                  );
                })}

                {/* Today marker */}
                {todayOffset >= 0 && todayOffset < totalDays && (
                  <div style={{ left: todayOffset * dayWidth } /* dynamic value from data */} className="absolute bottom-0 top-0 z-[3] w-0.5 bg-primary">
                    <div className="absolute left-[-18px] top-[-18px] w-10 text-[10px] font-bold text-primary">TODAY</div>
                  </div>
                )}

                {/* Dependency lines */}
                <svg width={totalDays * dayWidth} height={gridHeight} className="pointer-events-none absolute left-0 top-0 z-1">
                  {deps.map(d => {
                    const midX = d.px + 10;
                    return <path key={d.id} d={`M ${d.px} ${d.py} H ${midX} V ${d.cy} H ${d.cx}`} fill="none" stroke="var(--muted-foreground)" strokeWidth={1.5} />;
                  })}
                </svg>

                {/* Bars */}
                {rowsWithLayout.map(r => {
                  if (r.kind === 'assignee-group') return null;

                  if (r.kind === 'parent-header') {
                    // Summary bar
                    const parentTask = r.task;
                    const range = getSummaryRange(parentTask.id);

                    if (parentTask.milestone) {
                      const size = 16;
                      return (
                        <div
                          key={parentTask.id}
                          onClick={() => onOpenTask(parentTask.id)}
                          title={`${parentTask.name} · milestone · ${fmtDate(parentTask.start)}`}
                          /* dynamic value from data */
                          style={{ top: r.top + (r.height - size) / 2, left: offsetDays(parentTask.start, project.start) * dayWidth - size / 2, ...epicPaletteStyle(EPIC_PALETTE[r.paletteIdx]) }}
                          className={cn('absolute h-4 w-4 rotate-45 rounded-[3px] cursor-pointer z-[2] bg-(--epic-bar)', hoverId === parentTask.id ? 'shadow-[0_2px_6px_rgba(31,33,36,0.25)]' : 'shadow-none')}
                          onMouseEnter={() => setHoverId(parentTask.id)}
                          onMouseLeave={() => setHoverId(null)}
                        />
                      );
                    }

                    return (
                      <div
                        key={parentTask.id}
                        onClick={() => onOpenTask(parentTask.id)}
                        onMouseEnter={() => setHoverId(parentTask.id)}
                        onMouseLeave={() => setHoverId(null)}
                        title={`${parentTask.name} · ${r.summary.done}/${r.summary.total} tasks · ${r.summary.avgProgress}%`}
                        /* dynamic value from data */
                        style={{ top: r.top + 5, left: range.left, width: range.width, height: r.height - 10, ...epicPaletteStyle(EPIC_PALETTE[r.paletteIdx]) }}
                        className={cn(
                          'absolute z-[2] cursor-pointer overflow-hidden rounded-md border-[1.5px] border-(--epic-bar)/40 bg-(--epic-bar)/15',
                          hoverId === parentTask.id ? 'shadow-[0_2px_6px_rgba(31,33,36,0.15)]' : 'shadow-none',
                        )}
                      >
                        <div
                          style={{ width: `${r.summary.avgProgress}%` } /* dynamic value from data */}
                          className="absolute bottom-0 left-0 top-0 bg-(--epic-bar)/33"
                        />
                        {range.width > 100 && dayWidth >= 16 && (
                          <span
                            style={{ lineHeight: `${r.height - 10}px` } /* dynamic value from data */}
                            className="relative whitespace-nowrap rounded bg-card px-1.5 py-0.5 text-[10.5px] font-bold text-card-foreground"
                          >
                            {parentTask.name} · {r.summary.done}/{r.summary.total}
                          </span>
                        )}
                      </div>
                    );
                  }

                  // kind === 'task'
                  const t = r.task;
                  const isCritical = criticalPathIds.has(t.id);
                  const left = offsetDays(t.start, project.start) * dayWidth;

                  if (t.milestone) {
                    const size = 16;
                    return (
                      <div
                        key={t.id}
                        onClick={() => onOpenTask(t.id)}
                        title={`${t.name} · milestone · ${fmtDate(t.start)}`}
                        /* dynamic value from data */
                        style={{ top: r.top + (r.height - size) / 2, left: left - size / 2, ...epicPaletteStyle(EPIC_PALETTE[r.paletteIdx]) }}
                        className={cn(
                          'absolute h-4 w-4 rotate-45 rounded-[3px] cursor-pointer z-[2]',
                          isCritical ? 'bg-red' : 'bg-(--epic-bar)',
                          hoverId === t.id ? 'shadow-[0_2px_6px_rgba(31,33,36,0.25)]' : 'shadow-none',
                        )}
                        onMouseEnter={() => setHoverId(t.id)}
                        onMouseLeave={() => setHoverId(null)}
                      />
                    );
                  }

                  const width = Math.max(t.duration * dayWidth - 4, 10);
                  const makeResizeHandler = (mode: 'resize-left' | 'resize-right') => (ev: React.MouseEvent) => {
                    ev.stopPropagation();
                    ganttDrag.current = { taskId: t.id, mode, startX: ev.clientX, origStart: t.start, origDuration: t.duration };
                    setIsDragging(true);
                  };
                  const leftResizeClasses = 'absolute -left-[3px] bottom-0 top-0 z-[3] w-2 cursor-col-resize';
                  const rightResizeClasses = 'absolute -right-[3px] bottom-0 top-0 z-[3] w-2 cursor-col-resize';
                  return (
                    <div
                      key={t.id}
                      onMouseEnter={() => setHoverId(t.id)}
                      onMouseLeave={() => setHoverId(null)}
                      title={`${t.name} · ${fmtRange(t.start, t.duration)} · drag to move, edges to resize`}
                      /* dynamic value from data */
                      style={{ top: r.top + 7, left, width, height: r.height - 14, ...epicPaletteStyle(EPIC_PALETTE[r.paletteIdx]) }}
                      className={cn(
                        'absolute z-[2] cursor-grab overflow-visible rounded-md',
                        isCritical ? 'border border-red/50 bg-red/15' : 'border border-(--epic-bar)/50 bg-(--epic-bar)/15',
                        hoverId === t.id ? 'shadow-[0_2px_6px_rgba(31,33,36,0.15)]' : 'shadow-none',
                      )}
                      onMouseDown={e => {
                        if (e.button !== 0) return;
                        e.stopPropagation();
                        ganttDrag.current = { taskId: t.id, mode: 'move', startX: e.clientX, origStart: t.start, origDuration: t.duration };
                        setIsDragging(true);
                      }}
                      onClick={() => { if (!didDrag.current) onOpenTask(t.id); }}
                    >
                      <div
                        style={{ width: `${t.progress}%` } /* dynamic value from data */}
                        className={cn('pointer-events-none absolute bottom-0 left-0 top-0 rounded-md opacity-90', isCritical ? 'bg-red' : 'bg-(--epic-bar)')}
                      />
                      {onUpdateTask && <div onMouseDown={makeResizeHandler('resize-left')} className={leftResizeClasses} />}
                      {onUpdateTask && <div onMouseDown={makeResizeHandler('resize-right')} className={rightResizeClasses} />}
                      {width > 60 && dayWidth >= 16 && (
                        <span
                          style={{ lineHeight: `${r.height - 14}px` } /* dynamic value from data */}
                          className={cn(
                            'pointer-events-none relative whitespace-nowrap pl-2 text-[11px]',
                            t.bold ? 'font-extrabold' : 'font-semibold',
                            'rounded bg-card px-1.5 py-0.5 text-card-foreground',
                          )}
                        >{t.name}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
