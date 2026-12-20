'use client';

import React, { useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { TaskListView } from '@/features/core/components/views';
import { useAppStore } from '@/features/core/store/useAppStore';
import { TaskLoadError } from '@/components/ui/task-load-error';
import { RouteSkeleton } from '@/components/ui/route-skeleton';
import { useProjectTasks } from '@/features/core/hooks/useProjectTasks';
import { useProjectTags } from '@/features/core/hooks/useProjectTags';
import { routes } from '@/shared/navigation/routes';
import { getSingleParam } from '@/shared/utils/routeParams';
import { useMemberDirectory } from '@/features/core/components/ui';
import { toDateInputValue } from '@/shared/utils/date-only';

export default function ProjectTasksPage() {
  const router = useRouter();
  const params = useParams();
  const projectId = getSingleParam(params.projectId);
  const state = useAppStore();

  // Fetch real tasks and tags from the API and sync into the store.
  const { loading: tasksLoading, error: tasksError, refetch: refetchTasks } = useProjectTasks(projectId);
  useProjectTags(projectId);

  const projectTasks = useMemo(() => state.tasksByProject[projectId] ?? [], [state.tasksByProject, projectId]);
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

  const tags = useMemo(() => state.tagsByProject[projectId] ?? [], [state.tagsByProject, projectId]);
  const sections = useMemo(() => state.sectionsByProject[projectId] ?? [], [state.sectionsByProject, projectId]);

  if (tasksError) return <TaskLoadError onRetry={() => void refetchTasks()} />;
  // Same placeholder as the project layout, so loading reads as one step.
  if (tasksLoading) return <RouteSkeleton />;

  return (
    <TaskListView
      tasks={filteredTasks}
      tags={tags}
      projects={state.projects}
      currentProjectId={projectId}
      allTasks={projectTasks}
      sections={sections}
      onOpenTask={id => {
        router.push(routes.task(projectId, id));
      }}
      onMove={(id, status) => state.moveStatus(projectId, id, status)}
      onToggleComplete={(id) => state.toggleComplete(projectId, id)}
      onReorder={(taskId, anchor) => state.reorderTask(projectId, taskId, anchor ?? undefined)}
      onQuickAdd={name => {
        state.quickAddTask(projectId, name, { status: 'backlog' });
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
      onSetTaskSection={(id, sectionId) => state.updateTask(projectId, id, { sectionId })}
      onAddSection={(name) => state.addSection(projectId, name)}
      onDeleteSection={(id) => state.deleteSection(projectId, id)}
      // Audit Table 5.1: the collapse chevron and rename affordances were
      // rendered but optional-chained to no-ops — the store actions existed
      // and were simply never passed down.
      onRenameSection={(id, name) => state.renameSection(projectId, id, name)}
      onToggleSectionCollapsed={(id) => state.toggleSectionCollapsed(projectId, id)}
    />
  );
}
