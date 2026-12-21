'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useProjectFiles } from './useProjectFiles';
import { fetchUploadProvider, uploadTaskFiles } from '@/features/files/upload/uploadTaskFiles';
import { reportUploadOutcome } from '@/features/files/upload/reportUploadOutcome';

/**
 * Provider-backed attachment mutations shared by the task views and the
 * new-task form.
 *
 * The connected provider is looked up once; an upload started before that
 * lookup finishes waits for it instead of wrongly saying "connect storage".
 */
export function useConnectedFileMutations(projectId: string) {
  const { refetch } = useProjectFiles(projectId);
  const providerRef = useRef<Promise<string | null> | null>(null);
  // undefined while the lookup runs; null when no storage is connected.
  const [uploadProvider, setUploadProvider] = useState<string | null | undefined>(undefined);

  const resolveProvider = useCallback(() => {
    providerRef.current ??= fetchUploadProvider();
    return providerRef.current;
  }, []);

  useEffect(() => {
    let active = true;
    void resolveProvider().then((provider) => { if (active) setUploadProvider(provider); });
    return () => { active = false; };
  }, [resolveProvider]);

  /**
   * Upload device files to the task. Resolves with the ids of the files that
   * uploaded (after the project's file list is refreshed), so a caller such
   * as the comment box can attach them straight away.
   */
  const uploadFiles = useCallback(async (files: File[], taskId: string): Promise<string[]> => {
    if (files.length === 0) return [];
    const provider = await resolveProvider();
    if (!provider) {
      toast.error('Connect Google Drive in Settings before uploading');
      return [];
    }
    const outcome = await uploadTaskFiles(projectId, taskId, files, provider);
    reportUploadOutcome(outcome);
    await refetch();
    return outcome.uploaded.map(file => file.id);
  }, [projectId, refetch, resolveProvider]);

  /** Remove the file's reference from the project. The file stays in the drive. */
  const removeFile = useCallback(async (fileId: string) => {
    try {
      const response = await fetch('/api/files/' + fileId, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? 'Delete failed');
      await refetch();
      toast.success('Removed from this project', { description: 'The file is still in your Google Drive.' });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to remove file');
    }
  }, [refetch]);

  return { uploadFiles, removeFile, refetch, uploadProvider };
}
