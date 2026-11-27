'use client';

import React, { useState, useMemo } from 'react';
import { ArrowRight, Link2, Filter } from 'lucide-react';
import { type Task } from '@/features/flowdeck/model';
import { Avatar, StatusPill, PriorityFlag, SectionHeader, useMemberDirectory, useProjectMembers } from '../ui';
import { useViewport } from '../../hooks/useViewport';
import { cn } from '@/lib/utils';

interface DependenciesViewProps {
  projectId?: string;
  tasks: Task[];
  onOpenTask: (id: string) => void;
}

export function DependenciesView({ projectId, tasks, onOpenTask }: DependenciesViewProps) {
  const { isMobile } = useViewport();
  const [filter, setFilter] = useState<'all' | 'blocked' | 'blocking'>('all');
  // Real project members — the mock teamById map rendered blank names for
  // every real user id (audit Table 5.1).
  useProjectMembers(projectId ?? null);
  const { lookup } = useMemberDirectory();

  // Build reverse deps map: taskId -> array of task IDs that depend on it
  const reverseDeps = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const t of tasks) {
      for (const depId of t.deps) {
        (map[depId] ??= []).push(t.id);
      }
    }
    return map;
  }, [tasks]);

  // Tasks with any dependency relationship
  const depTasks = useMemo(() => {
    return tasks.filter(t => {
      const hasDeps = t.deps.length > 0;
      const isBlocking = (reverseDeps[t.id]?.length || 0) > 0;
      if (filter === 'blocked') return hasDeps;
      if (filter === 'blocking') return isBlocking;
      return hasDeps || isBlocking;
    });
  }, [tasks, reverseDeps, filter]);

  // Stats
  const blockedCount = tasks.filter(t => t.deps.length > 0).length;
  const blockingCount = tasks.filter(t => (reverseDeps[t.id]?.length || 0) > 0).length;
  
  // Compute longest chain
  const longestChain = useMemo(() => {
    let max = 0;
    const visited = new Set<string>();
    function dfs(id: string, depth: number): void {
      if (depth > max) max = depth;
      if (visited.has(id)) return;
      visited.add(id);
      for (const depId of (tasks.find(t => t.id === id)?.deps || [])) {
        dfs(depId, depth + 1);
      }
      visited.delete(id);
    }
    for (const t of tasks) {
      if (t.deps.length > 0) dfs(t.id, 1);
    }
    return max;
  }, [tasks]);

  const filterBtnClasses = (active: boolean): string =>
    cn(
      'min-h-9 cursor-pointer rounded-btn border border-border px-3 py-1.5 font-semibold transition duration-150',
      isMobile ? 'text-xs' : 'text-[12.5px]',
      active ? 'border-foreground bg-foreground text-white' : 'bg-muted text-foreground',
    );

  return (
    <div>
      <SectionHeader title="Dependencies" subtitle="Task dependency chains and blockers" />
      
      {/* Summary stats */}
      <div className={cn('grid grid-cols-3', isMobile ? 'mb-4 gap-2' : 'mb-5 gap-3')}>
        {[
          { label: 'Blocked Tasks', value: blockedCount, color: 'text-amber', icon: '🚧' },
          { label: 'Blocking Tasks', value: blockingCount, color: 'text-red', icon: '⛔' },
          { label: 'Longest Chain', value: `${longestChain} task${longestChain !== 1 ? 's' : ''}`, color: 'text-teal', icon: '🔗' },
        ].map(stat => (
          <div key={stat.label} className={cn('rounded-xl border border-border bg-card', isMobile ? 'p-3' : 'p-4')}>
            <div className="text-[11px]">{stat.icon}</div>
            <div className={cn('mt-1 font-extrabold', isMobile ? 'text-lg' : 'text-[22px]', stat.color)}>{stat.value}</div>
            <div className="mt-0.5 text-xs font-semibold text-foreground">{stat.label}</div>
          </div>
        ))}
      </div>

      {/* Filter bar */}
      <div className="mb-4 flex items-center gap-1.5">
        <Filter size={14} className="text-muted-foreground" />
        {(['all', 'blocked', 'blocking'] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)} className={filterBtnClasses(filter === f)}>
            {f === 'all' ? 'All' : f === 'blocked' ? 'Blocked' : 'Blocking'}
          </button>
        ))}
      </div>

      {/* Dependency cards */}
      <div className="flex flex-col gap-3">
        {depTasks.map(t => {
          const deps = t.deps.map(id => tasks.find(tk => tk.id === id)).filter(Boolean) as Task[];
          const blocking = (reverseDeps[t.id] || []).map(id => tasks.find(tk => tk.id === id)).filter(Boolean) as Task[];
          const assigneeName = lookup(t.assignee)?.name ?? null;
          const isDone = t.status === 'done';

          return (
            <div key={t.id} className={cn('rounded-xl border border-border bg-card', isMobile ? 'px-4 py-3.5' : 'px-5 py-4')}>
              {/* Main task row */}
              <div className="flex cursor-pointer items-center gap-3" onClick={() => onOpenTask(t.id)}>
                <Avatar id={t.assignee} size={isMobile ? 32 : 36} />
                <div className="min-w-0 flex-1">
                  <div className={cn('truncate font-bold', isMobile ? 'text-sm' : 'text-[15px]', isDone ? 'line-through text-muted-foreground' : 'text-foreground')}>
                    {t.name}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <StatusPill status={t.status} />
                    <PriorityFlag priority={t.priority} />
                    {assigneeName && <span className="text-xs text-muted-foreground">{assigneeName}</span>}
                  </div>
                </div>
                {deps.length > 0 && (
                  <span className="whitespace-nowrap rounded-full bg-amber-soft px-2.5 py-[3px] text-[11px] font-bold text-amber">
                    {deps.filter(d => d.status !== 'done').length > 0 ? `${deps.filter(d => d.status !== 'done').length} blocker${deps.filter(d => d.status !== 'done').length !== 1 ? 's' : ''}` : 'Unblocked'}
                  </span>
                )}
              </div>

              {/* Blocked by section */}
              {deps.length > 0 && (
                <div className={cn('mt-3', isMobile ? 'ml-0' : 'ml-12')}>
                  <div className="mb-1.5 text-[11px] font-bold tracking-[0.5px] text-muted-foreground uppercase">BLOCKED BY</div>
                  <div className="flex flex-col gap-1">
                    {deps.map(d => {
                      const dDone = d.status === 'done';
                      return (
                        <div key={d.id} onClick={() => onOpenTask(d.id)} className={cn('flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5', dDone ? 'bg-gray-wash opacity-60' : 'bg-amber-soft opacity-100')}>
                          <ArrowRight size={14} className={cn('shrink-0 rotate-180', dDone ? 'text-muted-foreground' : 'text-amber')} />
                          <span className={cn('min-w-0 flex-1 truncate text-[13px] font-medium', dDone ? 'line-through text-muted-foreground' : 'text-foreground')}>{d.name}</span>
                          <StatusPill status={d.status} />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Blocking section */}
              {blocking.length > 0 && (
                <div className={cn('mt-2.5', isMobile ? 'ml-0' : 'ml-12')}>
                  <div className="mb-1.5 text-[11px] font-bold tracking-[0.5px] text-muted-foreground uppercase">BLOCKING</div>
                  <div className="flex flex-col gap-1">
                    {blocking.map(d => (
                      <div key={d.id} onClick={() => onOpenTask(d.id)} className="flex cursor-pointer items-center gap-2 rounded-lg bg-red-soft px-2.5 py-1.5">
                        <ArrowRight size={14} className="shrink-0 text-red" />
                        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">{d.name}</span>
                        <StatusPill status={d.status} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
        {depTasks.length === 0 && (
          <div className="p-12 text-center text-muted-foreground">
            <Link2 size={32} className="mb-3 inline-block text-border" />
            <div className="mb-1 text-[15px] font-semibold">No dependencies found</div>
            <div className="text-[13px]">Link tasks in Sheet or Timeline to create dependency chains.</div>
          </div>
        )}
      </div>
    </div>
  );
}
