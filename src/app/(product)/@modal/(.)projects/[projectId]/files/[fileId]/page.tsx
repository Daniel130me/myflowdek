'use client';

import React from 'react';
import { useParams, useRouter, notFound } from 'next/navigation';
import { FileViewerModal } from '@/features/core/components/modals';
import { useAppStore } from '@/features/core/store/useAppStore';
import { getFileForProject } from '@/features/files/selectors/getFileForProject';
import { useCloseOverlay } from '@/shared/navigation/useCloseOverlay';
import { routes } from '@/shared/navigation/routes';
import { getSingleParam } from '@/shared/utils/routeParams';

export default function InterceptedFileViewerPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = getSingleParam(params.projectId);
  const fileId = getSingleParam(params.fileId);
  const state = useAppStore();
  const close = useCloseOverlay(routes.projectFiles(projectId));

  const file = getFileForProject(state.filesByProject, projectId, fileId);
  if (!file) {
    notFound();
  }

  const tasks = state.tasksByProject[projectId] || [];

  return (
    <FileViewerModal
      file={file}
      allFiles={state.filesByProject[projectId] || []}
      allTasks={tasks}
      onClose={close}
      onNavigateFile={fid => router.push(routes.file(projectId, fid))}
    />
  );
}
