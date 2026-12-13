'use client';

import React, { useState, useMemo } from 'react';
import { type Task, type TimeLog, TODAY } from '@/features/flowdeck/model';
import { addDateOnlyDays, localDateString, toDateInputValue } from '@/shared/utils/date-only';
import { Avatar, SectionHeader, useProjectMembers } from '../ui';
import { useViewport } from '../../hooks/useViewport';
import { ChevronDown, ChevronRight, AlertTriangle, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';

export function TeamView({ tasks, timeLogs, projectId }: { tasks: Task[]; timeLogs?: TimeLog[]; projectId?: string | null }) {
  const { isMobile } = useViewport();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  // Real project members — drives the workload cards. Falls back to an
  // empty list when no project is selected.
  const { members } = useProjectMembers(projectId ?? null);

  const rows = useMemo(() => {
    return members.map(m => {
      const mine = tasks.filter(t => t.assignee === m.id);
      const active = mine.filter(t => t.status !== 'done');
      const done = mine.filter(t => t.status === 'done');
      // Capacity: real ProjectMember rows don't carry a per-user capacity
      // figure, so we default to a standard 40h work week. The legacy
      // MEMBER_CAPACITY map is keyed by demo ids and would never match real
      // user ids.
      const capacity = 40;

      /* Estimated hours: 6h/day * duration for active tasks */
      const estimatedHours = active.reduce((sum, t) => sum + t.duration * 6, 0);

      /* Actual logged hours */
      const memberTimeLogs = (timeLogs || []).filter(tl => tl.userId === m.id);
      const loggedMinutes = memberTimeLogs.reduce((sum, tl) => sum + tl.minutes, 0);
      const loggedHours = Math.round(loggedMinutes / 60 * 10) / 10;

      /* Allocation: estimated hours / capacity ratio (capped) */
      const allocation = Math.round((estimatedHours / capacity) * 100);

      /* Overlapping tasks (tasks whose date ranges overlap with each other) */
      const todayStr = localDateString(TODAY);
      const thisWeek = active.filter(t => {
        const start = toDateInputValue(t.start);
        const end = addDateOnlyDays(t.start, t.duration - 1);
        return Boolean(start) && start <= todayStr && end >= todayStr;
      });

      return {
        ...m, count: mine.length, active: active.length, done: done.length,
        capacity, estimatedHours, loggedHours, allocation,
        thisWeek: thisWeek.length, activeTasks: active,
      };
    });
  }, [members, tasks, timeLogs]);

  const totalCapacity = rows.reduce((s, r) => s + r.capacity, 0);
  const totalAllocated = rows.reduce((s, r) => s + r.estimatedHours, 0);
  const totalLogged = rows.reduce((s, r) => s + r.loggedHours, 0);

  return (
    <div>
      <SectionHeader title="Team Workload" subtitle={`${members.length} members · ${totalCapacity}h weekly capacity`} />

      {/* Summary stats */}
      <div className={cn('grid grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-3', isMobile ? 'mb-4 gap-2' : 'mb-5 gap-3')}>
        {[{ label: 'Total Allocated', value: `${totalAllocated}h`, sub: `${(totalCapacity ? Math.round(totalAllocated / totalCapacity * 100) : 0)}% of capacity`, color: totalAllocated / totalCapacity > 0.8 ? 'text-red' : 'text-primary' },
          { label: 'Total Logged', value: `${totalLogged}h`, sub: `${rows.reduce((s, r) => s + (r.count - r.active), 0)} tasks completed`, color: 'text-teal' },
          { label: 'Active This Week', value: `${rows.reduce((s, r) => s + r.thisWeek, 0)}`, sub: 'tasks in progress now', color: 'text-purple' },
        ].map(stat => (
          <div key={stat.label} className={cn('rounded-xl border border-border bg-card', isMobile ? 'p-3' : 'p-4')}>
            <div className={cn('font-extrabold', isMobile ? 'text-lg' : 'text-[22px]', stat.color)}>{stat.value}</div>
            <div className="mt-0.5 text-xs font-semibold text-foreground">{stat.label}</div>
            <div className="text-[11px] text-muted-foreground">{stat.sub}</div>
          </div>
        ))}
      </div>

      {/* Member cards */}
      <div className={cn('grid', isMobile ? 'grid-cols-1 gap-2.5' : 'grid-cols-2 gap-3.5')}>
        {rows.map(r => {
          const expanded = expandedId === r.id;
          const overAllocated = r.allocation > 100;
          const barText = overAllocated ? 'text-red' : r.allocation > 80 ? 'text-amber' : 'text-green';
          const barBg = overAllocated ? 'bg-red' : r.allocation > 80 ? 'bg-amber' : 'bg-green';

          return (
            <div key={r.id} className={cn('min-w-0 rounded-xl border bg-card transition-colors duration-150', isMobile ? 'p-3' : 'p-4', overAllocated ? 'border-red' : 'border-border')}>
              {/* Header */}
              <div className="flex items-center gap-2.5">
                <Avatar id={r.id} size={isMobile ? 38 : 42} />
                <div className="min-w-0 flex-1">
                  <div className={cn('flex flex-wrap items-center gap-1.5 break-words font-bold', isMobile ? 'text-sm' : 'text-[15px]')}>
                    {r.name}
                    {overAllocated && <AlertTriangle size={14} className="text-red" />}
                  </div>
                  <div className="text-xs text-muted-foreground">{r.role} · {r.capacity}h/week</div>
                </div>
                <div className="text-right">
                  <div className={cn('font-extrabold', isMobile ? 'text-[20px]' : 'text-[22px]', barText)}>{r.allocation}%</div>
                  <div className="text-[10px] text-muted-foreground">allocated</div>
                </div>
              </div>

              {/* Allocation bar */}
              <div className="mt-3">
                <div className="mb-[5px] flex flex-wrap justify-between gap-1 text-[11.5px] text-muted-foreground">
                  <span>{r.active} active task{r.active !== 1 ? 's' : ''} · {r.estimatedHours}h estimated</span>
                  <span>{r.loggedHours}h logged</span>
                </div>
                <div className="relative h-2 rounded bg-line-soft">
                  {/* Capacity fill (full width = 100%) */}
                  <div className={cn('h-full rounded transition-[width] duration-300', barBg)} style={{ width: `${Math.min(r.allocation, 100)}%` }} // dynamic width from allocation ratio
                  />
                  {/* Overallocation indicator */}
                  {overAllocated && (
                    <div className="absolute left-full -top-0.5 h-3 w-0.5 rounded-[1px] bg-red" />
                  )}
                </div>
                {overAllocated && (
                  <div className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-red">
                    <AlertTriangle size={11} /> Over-allocated by {r.allocation - 100}%
                  </div>
                )}
              </div>

              {/* Expandable task list */}
              {r.activeTasks.length > 0 && (
                <button
                  onClick={() => setExpandedId(expanded ? null : r.id)}
                  aria-expanded={expanded}
                  className="mt-2.5 flex min-h-11 cursor-pointer items-center gap-1 border-0 bg-transparent px-0 py-1 text-[11.5px] font-semibold text-teal"
                >
                  {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  {expanded ? 'Hide' : 'Show'} {r.activeTasks.length} task{r.activeTasks.length !== 1 ? 's' : ''}
                </button>
              )}
              {expanded && (
                <div className="mt-2 flex max-h-[180px] flex-col gap-1 overflow-y-auto">
                  {r.activeTasks.map(t => {
                    const taskLogs = (timeLogs || []).filter(tl => tl.taskId === t.id);
                    const taskMins = taskLogs.reduce((s, tl) => s + tl.minutes, 0);
                    return (
                      <div key={t.id} className="flex items-center gap-2 rounded-lg bg-muted px-2 py-1.5 text-xs">
                        <div className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                        <span className="min-w-0 flex-1 break-words font-medium text-foreground">{t.name}</span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">{t.duration * 6}h est.</span>
                        {taskMins > 0 && (
                          <span className="flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-teal">
                            <Clock size={10} /> {Math.round(taskMins / 60 * 10) / 10}h
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
