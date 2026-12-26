'use client';

import React, { Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { NewTaskFlow } from '@/features/core/components/modals';
import { useAuth } from '@/features/core/components/auth';
import { useAppStore } from '@/features/core/store/useAppStore';
import { useProjectMembers } from '@/features/core/components/ui';
import { useCloseOverlay } from '@/shared/navigation/useCloseOverlay';
import { routes } from '@/shared/navigation/routes';
import { useConnectedFileMutations } from '@/features/core/hooks/useConnectedFileMutations';
import { getSingleParam } from '@/shared/utils/routeParams';

/**
 * Intercepted new-task route (soft navigation renders the modal over the
 * current page). Reads the `parent` query param so "Add subtask" lands with
 * the right parent pre-selected (audit Table 5.1) — same contract as the
 * non-intercepted /tasks/new page.
 */
function InterceptedNewTaskInner() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = getSingleParam(params.projectId);
  const state = useAppStore();
  const close = useCloseOverlay(routes.projectTasks(projectId));

  const project = state.projects[projectId];
  const tasks = state.tasksByProject[projectId] || [];
  const tags = state.tagsByProject[projectId] || [];
  const { members } = useProjectMembers(projectId);
  const fileMutations = useConnectedFileMutations(projectId);
  const currentUserId = useAuth().user?.id ?? '';

  // Only honour the param when the referenced task exists in this project;
  // a stale or hand-edited URL falls back to "None (top-level task)".
  const parentParam = searchParams.get('parent');
  const defaultParentId = parentParam && tasks.some(t => t.id === parentParam) ? parentParam : null;

  return (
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
  );
}

export default function InterceptedNewTaskPage() {
  return (
    <Suspense fallback={null}>
      <InterceptedNewTaskInner />
    </Suspense>
  );
}
