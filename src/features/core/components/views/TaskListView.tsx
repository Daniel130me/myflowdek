'use client';

import React, { useState, useMemo, useRef, useCallback } from 'react';
import { MoreHorizontal, GripVertical, Plus, Repeat, ChevronRight, ChevronDown, Trash2, X } from 'lucide-react';
import { STATUS_META, STATUS_ORDER, fmtRange, getDueDateStatus, dueDateOffsetLabel, type Task, type Tag, type Project, type Section, type TaskStatus } from '@/features/core/model';
import { STATUS_PILL_CLASSES, STATUS_DOT_CLASSES, DUE_CHIP_CLASSES } from '@/features/core/model/palette';
import { Avatar, StatusPill, PriorityFlag, SectionHeader, TaskCheckbox, TagPills, TagFilterBar, TaskContextMenu, InlineTaskName, useMemberDirectory, useConfirmDialog } from '../ui';
import { cn } from '@/lib/utils';
import { useViewport } from '../../hooks/useViewport';
import { addDateOnlyDays, addDateOnlyMonths, toDateInputValue } from '@/shared/utils/date-only';

function computeNextDateStr(dateStr: string, recurrence: string): string {
  const dateOnly = toDateInputValue(dateStr);
  if (!dateOnly) return dateStr;
  switch (recurrence) {
    case 'daily': return addDateOnlyDays(dateOnly, 1);
    case 'weekly': return addDateOnlyDays(dateOnly, 7);
    case 'monthly': return addDateOnlyMonths(dateOnly, 1);
    default: return dateStr;
  }
}

/* ---- Shared desktop-table grid template (rows + headers all align) ---- */
const GRID_COLS =
  'grid grid-cols-[28px_36px_2.4fr_1fr_1fr_1fr_1.3fr_40px] items-center';

/** Recurrence pill — closed palette (teal chip), shared mobile + desktop. */
const RECURRENCE_PILL =
  'inline-flex items-center gap-[3px] rounded-full bg-teal-soft px-[7px] py-0.5 text-[10px] font-bold text-teal';

/** Section rename / quick-add text inputs (accent ring on focus). */
const SECTION_INPUT =
  'min-w-0 flex-1 rounded-md border-[1.5px] border-primary bg-card px-2 py-[3px] text-[13px] font-bold outline-none';

/** Tiny ghost delete button on section rows. */
const SECTION_DELETE_BTN =
  'flex cursor-pointer rounded-md border-0 bg-transparent p-1 text-muted-foreground';

/* ---- Section header row for desktop table ---- */
function DesktopSectionRow({ section, collapsed, onToggle, onRename, onDelete }: {
  section: Section;
  collapsed: boolean;
  onToggle: () => void;
  onRename: (name: string) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(section.name);
  const inputRef = useRef<HTMLInputElement>(null);

  const save = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== section.name) onRename(trimmed);
    setEditing(false);
  };

  if (editing) {
    return (
      <div
        className={cn('fd-section-row', GRID_COLS, 'border-b border-border bg-gray-wash px-4 py-2')}
      >
        <div />
        <div />
        <div className="flex items-center gap-1.5">
          <ChevronRight size={16} className="shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            autoFocus
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
            onBlur={save}
            className="w-full rounded-md border-[1.5px] border-primary bg-card px-2 py-[3px] text-[13px] font-bold shadow-[0_0_0_3px_rgba(254,128,41,0.12)] outline-none"
          />
        </div>
        <div />
        <div className="flex items-center gap-1">
          <span className="text-[11px] text-muted-foreground">{section.name}</span>
        </div>
        <div /><div /><div />
      </div>
    );
  }

  return (
    <div
      className={cn('fd-section-row', GRID_COLS, 'cursor-pointer border-b border-border bg-gray-wash px-4 py-2')}
    >
      <div />
      <div />
      <div className="flex min-w-0 items-center gap-1.5" onClick={onToggle}>
        {collapsed ? <ChevronRight size={16} className="shrink-0 text-muted-foreground" /> : <ChevronDown size={16} className="shrink-0 text-muted-foreground" />}
        <span className="text-[13px] font-bold uppercase tracking-[0.5px] text-foreground" onDoubleClick={(e) => { e.stopPropagation(); setDraft(section.name); setEditing(true); }}>{section.name}</span>
      </div>
      <div />
      <div className="flex items-center gap-1">
        <span className="text-[11px] text-muted-foreground">{section.name}</span>
      </div>
      <div />
      <div className="flex items-center justify-end gap-1">
        <button onClick={(e) => { e.stopPropagation(); onDelete(); }} className={SECTION_DELETE_BTN} title="Delete section"><Trash2 size={13} /></button>
      </div>
      <div />
    </div>
  );
}

/* ---- Section header for mobile card layout ---- */
function MobileSectionHeader({ section, collapsed, onToggle, onRename, onDelete }: {
  section: Section;
  collapsed: boolean;
  onToggle: () => void;
  onRename: (name: string) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(section.name);

  const save = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== section.name) onRename(trimmed);
    setEditing(false);
  };

  return (
    <div className="flex cursor-pointer items-center gap-2 px-1 py-1.5" onClick={onToggle}>
      {collapsed ? <ChevronRight size={16} className="text-muted-foreground" /> : <ChevronDown size={16} className="text-muted-foreground" />}
      {editing ? (
        <input
          autoFocus
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
          onBlur={save}
          onClick={e => e.stopPropagation()}
          className={SECTION_INPUT}
        />
      ) : (
        <span
          onDoubleClick={(e) => { e.stopPropagation(); setDraft(section.name); setEditing(true); }}
          className="flex-1 text-[13px] font-bold uppercase tracking-[0.5px] text-foreground"
        >{section.name}</span>
      )}
      <button onClick={(e) => { e.stopPropagation(); onDelete(); }} className={SECTION_DELETE_BTN}><Trash2 size={14} /></button>
    </div>
  );
}

/* ---- Add Section Button ---- */
function AddSectionButton({ onAdd }: { onAdd: (name: string) => void }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const confirm = () => {
    if (name.trim()) {
      onAdd(name.trim());
      setName('');
    }
    setAdding(false);
  };

  if (adding) {
    return (
      <div className="flex items-center gap-1.5 py-1.5">
        <input
          ref={inputRef}
          autoFocus
          value={name}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') confirm(); if (e.key === 'Escape') setAdding(false); }}
          onBlur={() => { if (!name.trim()) setAdding(false); }}
          placeholder="Section name..."
          className="min-w-0 flex-1 rounded-lg border-[1.5px] border-primary bg-card px-2.5 py-1.5 text-xs outline-none"
        />
        <button onClick={confirm} className="cursor-pointer whitespace-nowrap rounded-lg border-0 bg-primary px-3 py-1.5 text-xs font-semibold text-white">Add</button>
        <button onClick={() => setAdding(false)} className="cursor-pointer border-0 bg-transparent p-1 text-muted-foreground"><X size={16} /></button>
      </div>
    );
  }

  return (
    <button
      onClick={() => setAdding(true)}
      className="flex cursor-pointer items-center gap-1.5 border-0 bg-transparent px-0 py-1.5 text-xs font-semibold text-primary"
    >
      <Plus size={14} /> Add section
    </button>
  );
}

interface TaskListViewProps {
  tasks: Task[];
  tags?: Tag[];
  projects?: Record<string, Project>;
  currentProjectId?: string | null;
  allTasks?: Task[];
  sections?: Section[];
  onOpenTask: (id: string) => void;
  onMove: (id: string, status: string) => void;
  onToggleComplete: (id: string) => void;
  onReorder: (taskId: string, anchor?: { beforeTaskId?: string | null; afterTaskId?: string | null } | null) => void;
  onQuickAdd: (name: string) => void;
  onUpdateTask?: (id: string, patch: Partial<Task>) => void;
  onRemoveTask?: (id: string) => void;
  onDuplicateTask?: (id: string) => void;
  onToggleTaskTag?: (taskId: string, tagId: string) => void;
  onMoveToProject?: (taskId: string, targetProjectId: string) => void;
  onPromoteSubtask?: (taskId: string) => void;
  onDemoteToSubtask?: (taskId: string, newParentId: string) => void;
  /* #35: Sections */
  onAddSection?: (name: string) => void;
  onRenameSection?: (sectionId: string, name: string) => void;
  onDeleteSection?: (sectionId: string) => void;
  onToggleSectionCollapsed?: (sectionId: string) => void;
  /* #31/#35: Recurrence & section assignment in context menu */
  onSetRecurrence?: (taskId: string, recurrence: string | undefined) => void;
  onSetTaskSection?: (taskId: string, sectionId: string | null) => void;
}

export function TaskListView({ tasks, tags = [], projects, currentProjectId, allTasks = [], sections = [], onOpenTask, onMove, onToggleComplete, onReorder, onQuickAdd, onUpdateTask, onRemoveTask, onDuplicateTask, onToggleTaskTag, onMoveToProject, onPromoteSubtask, onDemoteToSubtask, onAddSection, onRenameSection, onDeleteSection, onToggleSectionCollapsed, onSetRecurrence, onSetTaskSection }: TaskListViewProps) {
  const { isMobile } = useViewport();
  const confirmDialog = useConfirmDialog();
  const { lookup: lookupMember } = useMemberDirectory();
  const [sortKey, setSortKey] = useState('manual');
  const [tagFilter, setTagFilter] = useState<Set<string>>(new Set());
  const tagMap = useMemo(() => Object.fromEntries(tags.map(t => [t.id, t])), [tags]);
  const filteredByTag = useMemo(() => {
    if (tagFilter.size === 0) return tasks;
    return tasks.filter(t => (t.tags || []).some(tagId => tagFilter.has(tagId)));
  }, [tasks, tagFilter]);
  const sorted = useMemo(() => {
    const arr = [...filteredByTag];
    if (sortKey === 'manual') return arr;
    if (sortKey === 'start') return arr.sort((a, b) => (toDateInputValue(a.start) || '9999-12-31').localeCompare(toDateInputValue(b.start) || '9999-12-31'));
    if (sortKey === 'priority') return arr.sort((a, b) => ['urgent', 'high', 'medium', 'low'].indexOf(a.priority) - ['urgent', 'high', 'medium', 'low'].indexOf(b.priority));
    return arr.sort((a, b) => a.name.localeCompare(b.name));
  }, [filteredByTag, sortKey]);

  /* Section grouping: when sections exist, group tasks by sectionId */
  const hasSections = sections.length > 0;
  // "1 task", "3 of 5 tasks"; and an empty list explains why it is empty.
  const listSubtitle = `${filteredByTag.length}${filteredByTag.length !== tasks.length ? ` of ${tasks.length}` : ''} ${tasks.length === 1 ? 'task' : 'tasks'}`;
  const emptyMessage = tasks.length === 0 ? 'No tasks yet. Add the first one below.' : 'No tasks match the selected tags.';
  const sortedSections = useMemo(() => [...sections].sort((a, b) => a.position - b.position), [sections]);
  const tasksBySection = useMemo(() => {
    if (!hasSections) return null;
    const map = new Map<string, Task[]>();
    const unsectioned: Task[] = [];
    for (const t of sorted) {
      if (t.sectionId && sections.some(sec => sec.id === t.sectionId)) {
        const arr = map.get(t.sectionId) || [];
        arr.push(t);
        map.set(t.sectionId, arr);
      } else {
        unsectioned.push(t);
      }
    }
    return { map, unsectioned };
  }, [sorted, hasSections, sections]);

  /* Desktop drag-to-reorder state (must be before conditional return) */
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);

  const handleDragStart = useCallback((idx: number) => {
    setDragIdx(idx);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, idx: number) => {
    e.preventDefault();
    if (dragIdx !== null && dragIdx !== idx) {
      setOverIdx(idx);
    }
  }, [dragIdx]);

  const handleDragLeave = useCallback(() => {
    setOverIdx(null);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent, idx: number) => {
    e.preventDefault();
    if (dragIdx !== null && dragIdx !== idx && sorted[dragIdx] && sorted[idx] && sortKey === 'manual') {
      const taskId = sorted[dragIdx].id;
      // Anchor on the neighbour occupying the drop position (audit H-07):
      // `sorted` is filtered/sorted, so its index is meaningless to the
      // store's global order — the target task's id travels with the drop.
      const target = sorted[idx];
      if (target && (sorted[dragIdx].sectionId || null) === (target.sectionId || null)) onReorder(taskId, dragIdx < idx ? { afterTaskId: target.id } : { beforeTaskId: target.id });
    }
    setDragIdx(null);
    setOverIdx(null);
  }, [sorted, dragIdx, onReorder, sortKey]);

  const handleDragEnd = useCallback(() => {
    setDragIdx(null);
    setOverIdx(null);
  }, []);

  /* ---- Shared: render a single mobile task card ---- */
  const renderMobileCard = (t: Task) => {
    const meta = STATUS_META[t.status];
    const isDone = t.status === 'done';
    const dueStatus = getDueDateStatus(t.dueDate, t.status);
    return (
      <TaskContextMenu
        key={t.id}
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
        sections={sections}
        onSetTaskSection={onSetTaskSection}
      >
        <div
          role="button"
          tabIndex={0}
          onClick={() => onOpenTask(t.id)}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenTask(t.id);
            }
          }}
          className="min-w-0 cursor-pointer rounded-xl border border-border bg-card px-3 py-3.5 text-card-foreground"
        >
          <div className={cn('flex items-start gap-2.5', t.description ? 'mb-1.5' : 'mb-2')}>
            <TaskCheckbox done={isDone} onToggle={e => { e.stopPropagation(); onToggleComplete(t.id); }} size={20} />
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                <InlineTaskName name={t.name} isDone={isDone} className={cn('min-w-0 flex-1 basis-32 break-words text-sm', isDone ? 'line-through text-muted-foreground' : 'text-foreground')} onSave={(newName) => onUpdateTask?.(t.id, { name: newName })} onOpenTask={() => onOpenTask(t.id)} />
                <PriorityFlag priority={t.priority} />
              </div>
            </div>
          </div>
          {t.description && (
            <div className="mb-1.5 ml-[30px] break-words whitespace-pre-wrap text-xs leading-snug text-muted-foreground">{t.description}</div>
          )}
          {t.tags && t.tags.length > 0 && <div className="mb-2 ml-[30px]"><TagPills tags={t.tags} tagMap={tagMap} /></div>}
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <Avatar id={t.assignee} size={22} />
              <span className="text-xs text-muted-foreground">{lookupMember(t.assignee)?.name || (t.assignee ? 'Unknown' : 'Unassigned')}</span>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {t.recurrence && (
                <span title={t.dueDate ? `Next: ${computeNextDateStr(t.dueDate, t.recurrence)}` : 'Recurring task'} className={RECURRENCE_PILL}><Repeat size={9} />{t.recurrence}</span>
              )}
              {t.dueDate && dueStatus !== 'none' && (
                <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', DUE_CHIP_CLASSES[dueStatus])}>{dueDateOffsetLabel(t.dueDate, t.status)}</span>
              )}
              {!t.dueDate && <span className="text-xs text-muted-foreground">No due date</span>}
            </div>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <StatusPill status={t.status} />
            <div className="ml-3 h-1 max-w-[100px] flex-1 rounded-[2px] bg-border">
              {/* dynamic % width from task progress data */}
              <div style={{ width: `${t.progress}%` }} className={cn('h-full rounded-[2px]', STATUS_DOT_CLASSES[t.status as TaskStatus])} />
            </div>
            <span className="ml-2 text-[11px] text-muted-foreground">{t.progress}%</span>
          </div>
        </div>
      </TaskContextMenu>
    );
  };

  /* ---- Shared: render a single desktop task row ---- */
  const renderDesktopRow = (t: Task, idx: number) => {
    const isDone = t.status === 'done';
    const dueStatus = getDueDateStatus(t.dueDate, t.status);
    return (
      <TaskContextMenu
        key={t.id}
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
        sections={sections}
        onSetTaskSection={onSetTaskSection}
      >
        <div
          className={cn(
            'fd-task-row',
            GRID_COLS,
            'relative cursor-default border-b border-border px-4 py-[11px] text-[13px]',
            dragIdx === idx && 'opacity-40',
          )}
          draggable={sortKey === 'manual'}
          onDragStart={() => handleDragStart(idx)}
          onDragOver={e => handleDragOver(e, idx)}
          onDragLeave={handleDragLeave}
          onDrop={e => handleDrop(e, idx)}
          onDragEnd={handleDragEnd}
        >
          {overIdx === idx && (
            <div className="absolute inset-x-0 -top-px z-[2] h-[2.5px] rounded-[1px] bg-[#2563EB]" />
          )}
          <div className="fd-grip-handle flex cursor-grab items-center justify-center">
            <GripVertical size={14} className="text-muted-foreground" />
          </div>
          <div><TaskCheckbox done={isDone} onToggle={e => { e.stopPropagation(); onToggleComplete(t.id); }} size={18} /></div>
          <div className="fd-sticky-name sticky left-16 z-[1] bg-card shadow-[inset_-1px_0_0_var(--border)]">
            <InlineTaskName name={t.name} isDone={isDone} className={cn(isDone ? 'line-through text-muted-foreground' : 'text-foreground')} onSave={(newName) => onUpdateTask?.(t.id, { name: newName })} onOpenTask={() => onOpenTask(t.id)} />
            {t.tags && t.tags.length > 0 && <div className="mt-1"><TagPills tags={t.tags} tagMap={tagMap} /></div>}
          </div>
          <div className="flex items-center gap-1.5"><Avatar id={t.assignee} size={20} /><span className="text-xs">{lookupMember(t.assignee)?.name.split(' ')[0]}</span></div>
          <div className="flex flex-wrap items-center gap-1.5">
            {t.recurrence && (
              <span title={t.dueDate ? `Next: ${computeNextDateStr(t.dueDate, t.recurrence)}` : 'Recurring task'} className={RECURRENCE_PILL}><Repeat size={9} />{t.recurrence}</span>
            )}
            {t.dueDate ? (
              <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', DUE_CHIP_CLASSES[dueStatus])}>{dueDateOffsetLabel(t.dueDate, t.status)}</span>
            ) : (
              <span className="text-xs text-muted-foreground">{fmtRange(t.start, t.duration)}</span>
            )}
          </div>
          <div><PriorityFlag priority={t.priority} /></div>
          <div>
            <select value={t.status} onChange={e => onMove(t.id, e.target.value)} className={cn('cursor-pointer rounded-btn border border-border px-2 py-[5px] text-xs font-semibold', STATUS_PILL_CLASSES[t.status] ?? 'bg-card text-foreground')}>
              {STATUS_ORDER.map(s => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
            </select>
          </div>
          <button onClick={() => onOpenTask(t.id)} className="cursor-pointer border-0 bg-transparent text-muted-foreground"><MoreHorizontal size={16} /></button>
        </div>
      </TaskContextMenu>
    );
  };

  /* ---- Section-aware right side content ---- */
  const headerRight = (
    <div className={cn('flex w-full flex-wrap items-center gap-2', isMobile ? 'justify-start' : 'justify-end')}>
      {onAddSection && <AddSectionButton onAdd={onAddSection} />}
      <TagFilterBar tags={tags} selectedTagIds={tagFilter} onToggleTag={id => setTagFilter(prev => { const n = new Set(prev); if (n.has(id)) { n.delete(id); } else { n.add(id); } return n; })} onClearAll={() => setTagFilter(new Set())} />
      {!hasSections && ['manual', 'start', 'priority', 'name'].map(k => (
        <button key={k} onClick={() => setSortKey(k)} className={cn(
          'cursor-pointer rounded-btn border border-border px-2.5 py-1.5 font-semibold capitalize',
          isMobile ? 'min-h-9 text-[11px]' : 'text-xs',
          sortKey === k ? 'bg-foreground text-background' : 'bg-muted text-foreground',
        )}>{isMobile ? k : `Sort: ${k}`}</button>
      ))}
    </div>
  );

  /* ---- Build sectioned content arrays ---- */
  const mobileSectionsContent = hasSections && tasksBySection ? (
    <>
      {sortedSections.map(sec => {
        const secTasks = tasksBySection.map.get(sec.id) || [];
        return (
          <React.Fragment key={sec.id}>
            <MobileSectionHeader
              section={sec}
              collapsed={!!sec.collapsed}
              onToggle={() => onToggleSectionCollapsed?.(sec.id)}
              onRename={(name) => onRenameSection?.(sec.id, name)}
              onDelete={() => { void confirmDialog({ title: `Delete section "${sec.name}"?`, description: 'Its tasks will be moved to unsectioned.', confirmLabel: 'Delete section' }).then(ok => { if (ok) onDeleteSection?.(sec.id); }); }}
            />
            {!sec.collapsed && secTasks.map(t => renderMobileCard(t))}
          </React.Fragment>
        );
      })}
      {tasksBySection.unsectioned.length > 0 && (
        <>
          {sortedSections.length > 0 && <div className="px-1 py-1.5 text-[11px] font-bold uppercase tracking-[0.5px] text-muted-foreground">UNSECTIONED</div>}
          {tasksBySection.unsectioned.map(t => renderMobileCard(t))}
        </>
      )}
    </>
  ) : null;

  const desktopSectionsContent = hasSections && tasksBySection ? (
    <>
      {sortedSections.map(sec => {
        const secTasks = tasksBySection.map.get(sec.id) || [];
        return (
          <React.Fragment key={sec.id}>
            <DesktopSectionRow
              section={sec}
              collapsed={!!sec.collapsed}
              onToggle={() => onToggleSectionCollapsed?.(sec.id)}
              onRename={(name) => onRenameSection?.(sec.id, name)}
              onDelete={() => { void confirmDialog({ title: `Delete section "${sec.name}"?`, description: 'Its tasks will be moved to unsectioned.', confirmLabel: 'Delete section' }).then(ok => { if (ok) onDeleteSection?.(sec.id); }); }}
            />
            {!sec.collapsed && secTasks.map(t => renderDesktopRow(t, sorted.findIndex(row => row.id === t.id)))}
          </React.Fragment>
        );
      })}
      {tasksBySection.unsectioned.length > 0 && (
        <>
          {sortedSections.length > 0 && (
            <div className={cn('grid grid-cols-[28px_36px_2.4fr_1fr_1fr_1fr_1.3fr_40px] border-b border-border bg-gray-wash px-4 py-1.5 text-[10px] font-bold tracking-[0.8px] text-muted-foreground uppercase')}><div /><div /><div>UNSECTIONED</div><div /><div /><div /><div /><div /></div>
          )}
          {tasksBySection.unsectioned.map(t => renderDesktopRow(t, sorted.findIndex(row => row.id === t.id)))}
        </>
      )}
    </>
  ) : null;

  /* ================================================================== */
  /*  Mobile layout                                                     */
  /* ================================================================== */
  if (isMobile) {
    return (
      <div>
        <SectionHeader title="Tasks" subtitle={listSubtitle} right={headerRight} />
        <div className="flex flex-col gap-2">
          {mobileSectionsContent || sorted.map(t => renderMobileCard(t))}
          {sorted.length === 0 && <div className="p-6 text-center text-[13px] text-muted-foreground">{emptyMessage}</div>}
          <QuickAddRow onQuickAdd={onQuickAdd} placeholder="Type a task name and press Enter..." />
        </div>
      </div>
    );
  }

  /* ================================================================== */
  /*  Desktop layout                                                    */
  /* ================================================================== */
  return (
    <div>
      <SectionHeader title="Tasks" subtitle={listSubtitle} right={headerRight} />
      {/* Bounded panel: long task lists scroll inside while the column labels
          stay pinned (documents.module.css pattern, audit Table 6.1). */}
      <div className="max-h-[min(600px,70dvh)] overflow-auto rounded-xl border border-border bg-card">
        <div className="min-w-[720px]">
          <div className={cn(GRID_COLS, 'sticky top-0 z-[2] border-b border-border bg-card px-4 py-2.5 text-[11.5px] font-bold tracking-[0.8px] text-muted-foreground')}><div /><div /><div className="sticky left-16 z-[1] bg-card shadow-[inset_-1px_0_0_var(--border)]">TASK</div><div>ASSIGNEE</div><div>DUE DATE</div><div>PRIORITY</div><div>STATUS</div><div /></div>
          {desktopSectionsContent || sorted.map((t, idx) => renderDesktopRow(t, idx))}
          {sorted.length === 0 && <div className="p-6 text-center text-[13px] text-muted-foreground">{emptyMessage}</div>}
          <QuickAddRow onQuickAdd={onQuickAdd} placeholder="Type a task name and press Enter..." isDesktop />
          <style>{`
            .fd-task-row:hover .fd-grip-handle { opacity: 1 !important; }
            .fd-task-row .fd-grip-handle { opacity: 1; transition: opacity 0.15s; }
            .fd-task-row:hover { background: var(--muted); }
            /* Pinned name cell follows the row hover tint (sticky bg is solid). */
            .fd-task-row:hover .fd-sticky-name { background: var(--muted); }
            .fd-section-row:hover { background: var(--muted) !important; }
          `}</style>
        </div>
      </div>
    </div>
  );
}

/* ---------- Quick Add Row ---------- */

function QuickAddRow({ onQuickAdd, placeholder, isDesktop = false }: { onQuickAdd: (name: string) => void; placeholder: string; isDesktop?: boolean }) {
  const [val, setVal] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && val.trim()) {
      onQuickAdd(val.trim());
      setVal('');
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  };

  if (isDesktop) {
    return (
      <div className={cn(GRID_COLS, 'min-h-11 px-4 py-2 text-[13px]')}>
        <div />
        <div className="flex items-center justify-center opacity-30">
          <Plus size={14} className="text-muted-foreground" />
        </div>
        <div>
          <input
            ref={inputRef}
            value={val}
            onChange={e => setVal(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className="w-full border-0 bg-transparent py-1 text-[13px] text-foreground outline-none"
          />
        </div>
        <div /><div /><div /><div /><div />
      </div>
    );
  }

  /* Mobile quick-add */
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2.5">
      <div className="flex items-center opacity-35">
        <Plus size={18} className="text-muted-foreground" />
      </div>
      <input
        ref={inputRef}
        value={val}
        onChange={e => setVal(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className="min-w-0 flex-1 border-0 bg-transparent py-1 text-sm text-foreground outline-none"
      />
    </div>
  );
}
