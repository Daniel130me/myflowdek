'use client';

import { useEffect } from 'react';
import { useFiles } from './useFiles';
import { useAppStore } from '@/features/core/store/useAppStore';

/**
 * Hook that fetches files for a project from the API and syncs them into
 * the Zustand store so the FilesView and board use real data.
 *
 * Returns `{ loading, refetch }`.
 */
export function useProjectFiles(projectId: string | null) {
  const { files, loading, refetch } = useFiles(projectId);
  const { syncProjectFiles } = useAppStore();

  useEffect(() => {
    if (projectId) {
      syncProjectFiles(projectId, files);
    }
  }, [projectId, files, syncProjectFiles]);

  return { loading, refetch };
}
