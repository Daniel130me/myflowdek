'use client';

import React from 'react';
import { useParams, useRouter, notFound } from 'next/navigation';
import { SheetView } from '@/features/core/components/views';
import { useAppStore } from '@/features/core/store/useAppStore';
import { TaskLoadError } from '@/components/ui/task-load-error';
import { RouteSkeleton } from '@/components/ui/route-skeleton';
import { useProjectTasks } from '@/features/core/hooks/useProjectTasks';
import { useMemberDirectory } from '@/features/core/components/ui';
import { toDateInputValue } from '@/shared/utils/date-only';
import { routes } from '@/shared/navigation/routes';
import { getSingleParam } from '@/shared/utils/routeParams';

export default function ProjectSheetPage() {
  const router = useRouter();
  const params = useParams();
  const projectId = getSingleParam(params.projectId);
  const state = useAppStore();

  // Fetch real tasks from the API and sync into the store.
  const { loading: tasksLoading, error: tasksError, refetch: refetchTasks } = useProjectTasks(projectId);

  const { lookup: lookupMember } = useMemberDirectory();
  if (!projectId) {
    notFound();
  }

  const tasks = state.tasksByProject[projectId] ?? [];
  const f = state.searchFilters;
  const q = state.searchQuery.trim().toLowerCase();
  const filteredTasks = tasks.filter(t => {
    const due = toDateInputValue(t.dueDate);
    return (!q || [t.name, t.description || '', lookupMember(t.assignee)?.name || ''].some(v=>v.toLowerCase().includes(q)))
      && (!f.assignees.length || f.assignees.includes(t.assignee))
      && (!f.statuses.length || f.statuses.includes(t.status))
      && (!f.priorities.length || f.priorities.includes(t.priority))
      && (!f.tags.length || (t.tags || []).some(id=>f.tags.includes(id)))
      && (!f.dueBefore || Boolean(due && due <= f.dueBefore))
      && (!f.dueAfter || Boolean(due && due >= f.dueAfter));
  });

  if (tasksError) return <TaskLoadError onRetry={() => void refetchTasks()} />;
  // Same placeholder as the project layout, so loading reads as one step.
  if (tasksLoading) return <RouteSkeleton />;

  return (
    <SheetView
      projectId={projectId}
      projectName={state.projects[projectId]?.name}
      tasks={filteredTasks}
      onOpenTask={id=>router.push(routes.task(projectId,id))}
      onUpdate={(id, patch) => state.updateTask(projectId, id, patch)}
      onAdd={(task) => state.addTask(projectId, task)}
      onRemove={(id) => state.removeTask(projectId, id)}
      grid={state.gridActions}
      onReorder={(taskId, anchor) => state.reorderTask(projectId, taskId, anchor ?? undefined)}
      onQuickAdd={name => {
        state.quickAddTask(projectId, name, { status: 'backlog' });
      }}
      onToggleComplete={(id) => state.toggleComplete(projectId, id)}
    />
  );
}
