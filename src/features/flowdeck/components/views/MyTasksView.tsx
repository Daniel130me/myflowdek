'use client';

import React, { useMemo } from 'react';
import { Calendar, AlertTriangle, Clock, CheckCircle2 } from 'lucide-react';
import {
  getDueDateStatus, dueDateOffsetLabel,
  type Tag,
} from '@/features/flowdeck/model';
import { addDateOnlyDays, localDateString } from '@/shared/utils/date-only';
import { DUE_CHIP_CLASSES, dataColorStyle } from '@/features/flowdeck/model/palette';
import { TaskCheckbox, TagPills, Avatar, SectionHeader, useMemberDirectory } from '../ui';
import { useViewport } from '../../hooks/useViewport';
import type { MyTaskItem } from '../../hooks/useMyTasks';
import { cn } from '@/lib/utils';

export interface MyTasksViewProps {
  tasks: MyTaskItem[];
  tagsByProject: Record<string, Tag[]>;
  onOpenTask: (id: string, projectId: string) => void;
  onToggleComplete: (id: string, projectId: string) => void;
}

/**
 * Renders the cross-project "My Tasks" view.
 *
 * Phase 4 (item 8): the task list is now fetched from `GET /api/tasks/my`
 * via the `useMyTasks` hook (the parent passes the result as `tasks`).
 * The view no longer reads from `state.tasksByProject` or filters by
 * `CURRENT_USER_ID` — the server resolves the current user from the
 * session and returns the canonical list.
 */
export function MyTasksView({
  tasks,
  tagsByProject,
  onOpenTask,
  onToggleComplete,
}: MyTasksViewProps) {
  const { isMobile } = useViewport();
  const { lookup } = useMemberDirectory();
  const todayStr = localDateString();

  // Back-compat: while we transition off the mock seed, mark the legacy
  // demo tasks (whose `assignee` is the mock user id 'u5') so the view
  // still renders them when the API hasn't returned real tasks yet.
  // Real API tasks carry `project` info directly.
  const myTasks = useMemo(() => tasks, [tasks]);

  /* Build a unified tag map for all projects */
  const allTagMap = useMemo(() => {
    const map: Record<string, Tag> = {};
    for (const tags of Object.values(tagsByProject)) {
      for (const t of tags) map[t.id] = t;
    }
    for (const task of tasks) for (const tag of task.tagDetails ?? []) map[tag.id] = tag;
    return map;
  }, [tagsByProject, tasks]);

  /* Categorize by explicit due date; unscheduled work is never called due today. */
  const pending = myTasks.filter(t => t.status !== 'done');
  const byDeadline = (a: MyTaskItem, b: MyTaskItem) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31') || a.name.localeCompare(b.name);
  const overdue = pending.filter(t => t.dueDate && t.dueDate < todayStr).sort(byDeadline);
  const dueToday = pending.filter(t => t.dueDate === todayStr).sort(byDeadline);
  const upcoming = pending.filter(t => t.dueDate && t.dueDate > todayStr && t.dueDate <= addDateOnlyDays(todayStr, 14)).sort(byDeadline);
  const later = pending.filter(t => t.dueDate && t.dueDate > addDateOnlyDays(todayStr, 14)).sort(byDeadline);
  const unscheduled = pending.filter(t => !t.dueDate).sort((a,b) => a.name.localeCompare(b.name));
  const completed = myTasks.filter(t => t.status === 'done').sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));

  function renderSection(title: string, icon: React.ReactNode, items: MyTaskItem[], _accentColor?: string) {
    if (items.length === 0) return null;
    return (
      <div className="mb-6">
        <div className="mb-2.5 flex items-center gap-2">
          {icon}
          <span className="text-sm font-bold text-foreground">{title}</span>
          <span className="text-xs text-muted-foreground">{items.length}</span>
        </div>
        <div className="flex flex-col gap-1.5">
          {items.map(t => {
            const dueStatus = getDueDateStatus(t.dueDate, t.status);
            // Resolve the assignee via the MemberDirectory (populated by
            // `useProjectMembers` for every opened project). Falls back to
            // undefined when the id is not yet registered.
            const assigneeId = t.assignee || '';
            const member = lookup(assigneeId);
            const projectName = t.project?.name ?? t.projectId ?? '';
            const projectColor = t.project?.color ?? 'var(--primary)';
            return (
              <div
                key={t.id}
                className={cn(
                  'flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-card transition-shadow duration-150',
                  isMobile ? 'px-3.5 py-3' : 'px-3.5 py-2.5',
                )}
                onClick={() => onOpenTask(t.id, t.projectId)}
              >
                <TaskCheckbox disabled={t.canEdit === false} done={t.status === 'done'} onToggle={e => { e.stopPropagation(); onToggleComplete(t.id, t.projectId); }} size={20} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button type="button" onClick={e => { e.stopPropagation(); onOpenTask(t.id, t.projectId); }} className={cn(
                      'text-left break-words font-semibold leading-tight',
                      isMobile ? 'text-sm' : 'text-[13.5px]',
                      t.status === 'done' ? 'line-through text-muted-foreground' : 'text-foreground',
                    )}>{t.name}</button>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    {projectName && (
                      <span
                        className="rounded-md bg-(--data-color)/10 px-2 py-0.5 text-[11.5px] font-semibold text-(--data-color)"
                        style={dataColorStyle(projectColor)} // data-driven project color
                      >
                        {projectName}
                      </span>
                    )}
                    {t.tags && t.tags.length > 0 && <TagPills tags={t.tags} tagMap={allTagMap} />}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {t.dueDate && dueStatus !== 'none' && (
                    <span className={cn('whitespace-nowrap rounded-full px-2 py-[3px] text-[11px] font-semibold', DUE_CHIP_CLASSES[dueStatus])}>{dueDateOffsetLabel(t.dueDate, t.status)}</span>
                  )}
                  {member && <Avatar id={assigneeId} size={24} />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const totalDone = myTasks.filter(t => t.status === 'done').length;
  const totalMy = myTasks.length;
  const totalPending = totalMy - totalDone;

  return (
    <div>
      <SectionHeader title="My Tasks" subtitle={`${totalPending} pending · ${totalDone} completed`} />

      {/* Summary bar */}
      <div className="mb-5 flex flex-wrap gap-2.5">
        {overdue.length > 0 && (
          <div className="flex items-center gap-1.5 rounded-btn border border-red-200 bg-red-soft px-3.5 py-2">
            <AlertTriangle size={15} className="text-red" />
            <span className="text-[12.5px] font-bold text-red-800">{overdue.length} overdue</span>
          </div>
        )}
        <div className="flex items-center gap-1.5 rounded-btn border border-amber-200 bg-amber-soft px-3.5 py-2">
          <Calendar size={15} className="text-amber" />
          <span className="text-[12.5px] font-bold text-amber-800">{dueToday.length} due today</span>
        </div>
        <div className="flex items-center gap-1.5 rounded-btn border border-border bg-muted px-3.5 py-2">
          <Clock size={15} className="text-muted-foreground" />
          <span className="text-[12.5px] font-bold text-muted-foreground">{totalPending} remaining</span>
        </div>
      </div>

      {myTasks.length === 0 && (
        <div className="p-12 text-center text-muted-foreground">
          <CheckCircle2 size={40} className="mb-3 text-border" />
          <div className="mb-1 text-[15px] font-semibold">No tasks assigned to you</div>
          <div className="text-[13px]">Tasks assigned to you will appear here.</div>
        </div>
      )}

      {renderSection('Overdue', <AlertTriangle size={16} className="text-red" />, overdue, '#DC2626')}
      {renderSection('Today', <Calendar size={16} className="text-amber" />, dueToday, '#D97706')}
      {renderSection('Upcoming', <Clock size={16} className="text-teal" />, upcoming, '#0891B2')}
      {renderSection('Later', <Clock size={16} className="text-muted-foreground" />, later)}
      {renderSection('No due date', <Clock size={16} className="text-muted-foreground" />, unscheduled)}
      {completed.length > 0 && renderSection('Completed', <CheckCircle2 size={16} className="text-green" />, completed)}
    </div>
  );
}
