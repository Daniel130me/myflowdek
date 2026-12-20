'use client';

import React from 'react';
import { useRouter, useParams, notFound } from 'next/navigation';
import { DashboardView } from '@/features/core/components/views';
import { useAppStore } from '@/features/core/store/useAppStore';
import { useProjectTasks } from '@/features/core/hooks/useProjectTasks';
import { useProjectComments } from '@/features/core/hooks/useProjectComments';
import { useProjectFiles } from '@/features/core/hooks/useProjectFiles';
import { useProjectMembers } from '@/features/core/hooks/useProjectMembers';
import { useProjectStatusUpdates } from '@/features/core/hooks/useProjectStatusUpdates';
import { routes } from '@/shared/navigation/routes';
import { getSingleParam } from '@/shared/utils/routeParams';
import { TaskLoadError } from '@/components/ui/task-load-error';
import { ProjectOverviewSkeleton } from '@/components/ui/skeleton';

/**
 * Project overview page — the project details, tasks, files, members, and
 * status updates all come from the real API. Mutations are wired through the
 * shared store (which performs optimistic updates + API persistence +
 * rollback on failure), so any change survives a browser refresh.
 */
export default function ProjectOverviewPage() {
  const router = useRouter();
  const params = useParams();
  const projectId = getSingleParam(params.projectId);
  const state = useAppStore();
  const projectFromStore = projectId ? state.projects[projectId] : undefined;

  // Fetch real tasks, comments, files, members, and status updates from the
  // API and sync into the store. The project itself is hydrated once at the
  // project layout level so this page does not make a redundant request.
  const { loading: tasksLoading, error: tasksError, refetch: refetchTasks } = useProjectTasks(projectId);
  useProjectComments(projectId);
  useProjectFiles(projectId);
  useProjectMembers(projectId);
  useProjectStatusUpdates(projectId);

  if (!projectId) {
    notFound();
  }

  // If the project has not reached the store yet, keep the page in a brief
  // loading state instead of fetching it again.
  if (!projectFromStore) {
    return <ProjectOverviewSkeleton />;
  }

  if (tasksLoading) return <ProjectOverviewSkeleton />;
  if (tasksError) return <TaskLoadError onRetry={() => void refetchTasks()} />;

  const project = projectFromStore;

  const canManage = project.role === 'OWNER' || project.role === 'ADMIN';
  const canPost = canManage || project.role === 'MEMBER';
  const tasks = state.tasksByProject[projectId!] ?? [];
  const files = state.filesByProject[projectId!] ?? [];
  const statusUpdates = state.statusUpdatesByProject[projectId!] ?? [];

  return (
    <DashboardView
      project={project}
      tasks={tasks}
      files={files}
      statusUpdates={statusUpdates}
      onUpdateProject={canManage ? state.updateProject : undefined}
      onToggleFavorite={state.toggleProjectFavorite}
      onArchive={canManage ? state.archiveProject : undefined}
      onSetMembers={canManage ? state.setProjectMembers : undefined}
      onAddStatusUpdate={canPost ? (text, color) => state.addProjectStatusUpdate(projectId!, text, color) : undefined}
      onDeleteStatusUpdate={canManage ? (updateId) => state.deleteProjectStatusUpdate(projectId!, updateId) : undefined}
      onSaveAsTemplate={canManage ? (name, includeTasks) => state.saveProjectAsTemplate(projectId!, name, includeTasks) : undefined}
      onOpenTask={taskId => router.push(routes.task(projectId!, taskId))}
    />
  );
}
