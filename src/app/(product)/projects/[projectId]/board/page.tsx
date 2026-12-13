'use client';

import React, { useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { BoardView } from '@/features/flowdeck/components/views';
import { useFlowDeck } from '@/features/flowdeck/store/useFlowDeck';
import { TaskLoadError } from '@/components/ui/task-load-error';
import { useProjectTasks } from '@/features/flowdeck/hooks/useProjectTasks';
import { useProjectTags } from '@/features/flowdeck/hooks/useProjectTags';
import { useProjectFiles } from '@/features/flowdeck/hooks/useProjectFiles';
import { routes } from '@/shared/navigation/routes';
import { getSingleParam } from '@/shared/utils/routeParams';
import { useMemberDirectory } from '@/features/flowdeck/components/ui';
import { toDateInputValue } from '@/shared/utils/date-only';

export default function ProjectBoardPage() {
  const router = useRouter();
  const params = useParams();
  const projectId = getSingleParam(params.projectId);
  const state = useFlowDeck();

  // Fetch real tasks, tags, and files from the API and sync into the store.
  const { loading: tasksLoading, error: tasksError, refetch: refetchTasks } = useProjectTasks(projectId);
  useProjectTags(projectId);
  useProjectFiles(projectId);

  const projectTasks = useMemo(() => state.tasksByProject[projectId] ?? [], [state.tasksByProject, projectId]);
  const projectFiles = useMemo(() => state.filesByProject[projectId] ?? [], [state.filesByProject, projectId]);
  const tags = useMemo(() => state.tagsByProject[projectId] ?? [], [state.tagsByProject, projectId]);
  const { lookup: lookupMember } = useMemberDirectory();

  const filteredTasks = useMemo(() => {
    let result = projectTasks;
    const { searchQuery, searchFilters } = state;

    /* Text search */
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter(t =>
        t.name.toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q) ||
        (lookupMember(t.assignee)?.name || '').toLowerCase().includes(q)
      );
    }
    /* Structured filters */
    const f = searchFilters;
    if (f.assignees.length) result = result.filter(t => f.assignees.includes(t.assignee));
    if (f.statuses.length) result = result.filter(t => f.statuses.includes(t.status));
    if (f.priorities.length) result = result.filter(t => f.priorities.includes(t.priority));
    if (f.tags.length) result = result.filter(t => (t.tags || []).some(tagId => f.tags.includes(tagId)));
    
    if (f.dueBefore) result = result.filter(t => {
      const due = toDateInputValue(t.dueDate);
      return Boolean(due && due <= f.dueBefore!);
    });
    if (f.dueAfter) result = result.filter(t => {
      const due = toDateInputValue(t.dueDate);
      return Boolean(due && due >= f.dueAfter!);
    });
    
    return result;
  }, [projectTasks, state.searchQuery, state.searchFilters, lookupMember]);

  if (tasksError) return <TaskLoadError onRetry={() => void refetchTasks()} />;
  if (tasksLoading) return <p role="status" className="p-6 text-sm text-muted-foreground">Loading tasks…</p>;

  return (
    <BoardView
      tasks={filteredTasks}
      files={projectFiles}
      tags={tags}
      projects={state.projects}
      currentProjectId={projectId}
      allTasks={projectTasks}
      onOpenTask={id => {
        router.push(routes.task(projectId, id));
      }}
      onMove={(id, status) => state.moveStatus(projectId, id, status)}
      onToggleComplete={(id) => state.toggleComplete(projectId, id)}
      onReorder={(taskId, anchor) => state.reorderTask(projectId, taskId, anchor ?? undefined)}
      onQuickAdd={(name, status) => {
        state.quickAddTask(projectId, name, { status });
      }}
      onUpdateTask={(id, patch) => state.updateTask(projectId, id, patch)}
      onRemoveTask={(id) => state.removeTask(projectId, id)}
      onDuplicateTask={id => {
        router.push(routes.taskDuplicate(projectId, id));
      }}
      onToggleTaskTag={(taskId, tagId) => state.toggleTaskTag(projectId, taskId, tagId)}
      onMoveToProject={(taskId, targetProjectId) => state.moveTaskToProject(projectId, taskId, targetProjectId)}
      onPromoteSubtask={(id) => state.promoteSubtask(projectId, id)}
      onDemoteToSubtask={(id, parentId) => state.demoteToSubtask(projectId, id, parentId)}
      onSetRecurrence={(id, recurrence) => state.updateTask(projectId, id, { recurrence: recurrence || null })}
    />
  );
}
