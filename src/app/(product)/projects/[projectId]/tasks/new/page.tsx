'use client';

import React, { Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import ProjectTasksPage from '../page';
import { NewTaskFlow } from '@/features/core/components/modals';
import { useAuth } from '@/features/core/components/auth';
import { useAppStore } from '@/features/core/store/useAppStore';
import { useProjectMembers } from '@/features/core/components/ui';
import { routes } from '@/shared/navigation/routes';
import { useConnectedFileMutations } from '@/features/core/hooks/useConnectedFileMutations';
import { getSingleParam } from '@/shared/utils/routeParams';

/**
 * Inner component that reads the `parent` query param (Next 16 requires
 * useSearchParams to sit inside a <Suspense> boundary during prerender).
 *
 * `?parent=<taskId>` threads the parent when arriving via "Add subtask"
 * (audit Table 5.1): previously the button opened the generic new-task
 * modal with "Parent task: None", silently creating an unrelated
 * top-level task unless the user re-selected the parent by hand.
 */
function NewTaskRouteInner() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = getSingleParam(params.projectId);
  const state = useAppStore();
  const close = () => router.push(routes.projectTasks(projectId));

  const parentParam = searchParams.get('parent');

  const project = state.projects[projectId];
  const tasks = state.tasksByProject[projectId] || [];
  const tags = state.tagsByProject[projectId] || [];
  const { members } = useProjectMembers(projectId);
  const fileMutations = useConnectedFileMutations(projectId);
  const currentUserId = useAuth().user?.id ?? '';

  // Only honour the param when the referenced task actually exists in this
  // project — a stale or hand-edited URL falls back to "None".
  const defaultParentId = parentParam && tasks.some(t => t.id === parentParam) ? parentParam : null;

  return (
    <>
      <ProjectTasksPage />
      <NewTaskFlow
        projectStart={project?.start || ''}
        projectName={project?.name}
        sections={state.sectionsByProject[projectId] || []}
        tasks={tasks}
        tags={tags}
        members={members}
        currentUserId={currentUserId}
        onQuickCreate={input => state.addTask(projectId, input)}
        defaultParentId={defaultParentId}
        onClose={close}
        uploadProvider={fileMutations.uploadProvider}
        onCreate={async (input, attachments) => {
          const id = await state.addTask(projectId, input);
          // Upload before opening the task so its attachment list is complete.
          if (id && attachments.length) await fileMutations.uploadFiles(attachments, id);
          if (id) router.replace(routes.task(projectId, id));
          return id;
        }}
      />
    </>
  );
}

export default function NewTaskRoutePage() {
  return (
    <Suspense fallback={null}>
      <NewTaskRouteInner />
    </Suspense>
  );
}
