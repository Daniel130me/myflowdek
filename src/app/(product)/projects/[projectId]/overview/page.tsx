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

  // A brand-new project's dashboard is a wall of zeros. Say what to do
  // next instead, right where the person is looking.
  const emptyPrompt = tasks.length === 0 && canPost ? (
    // A quiet hint, not a hero banner: one line of text and a small action.
    <div className="mx-auto mb-4 flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-primary/30 bg-accent px-4 py-3">
      <div className="min-w-0 flex-1 basis-[220px]">
        <div className="text-sm font-semibold text-foreground">No tasks yet</div>
        <div className="text-xs text-muted-foreground">Add one in a few taps: a name, then who, when and how urgent.</div>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => router.push(routes.projectBoard(projectId!))} className="min-h-9 cursor-pointer border-0 bg-transparent px-1 text-[13px] font-semibold text-muted-foreground hover:text-foreground">Open board</button>
        <button type="button" onClick={() => router.push(routes.newTask(projectId!))} className="min-h-9 cursor-pointer rounded-lg bg-primary px-3 text-[13px] font-semibold text-primary-foreground">Add a task</button>
      </div>
    </div>
  ) : null;

  return (
    <>
    {emptyPrompt}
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
    </>
  );
}
