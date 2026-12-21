'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter, useParams, notFound } from 'next/navigation';
import { FilesView } from '@/features/core/components/views';
import { CloudFilePickerModal, FileAccessModal, ShareFileModal } from '@/features/core/components/modals';
import { useAppStore } from '@/features/core/store/useAppStore';
import { useProjectFiles } from '@/features/core/hooks/useProjectFiles';
import { useProjectTasks } from '@/features/core/hooks/useProjectTasks';
import { routes } from '@/shared/navigation/routes';
import { getSingleParam } from '@/shared/utils/routeParams';
import { type FileItem } from '@/features/core/model';
import { toast } from 'sonner';

interface StorageConnection {
  provider: 'GOOGLE_DRIVE';
  providerEmail: string | null;
}

const providerDetails = {
  GOOGLE_DRIVE: { slug: 'google-drive', label: 'Google Drive' },
} as const;

/** Project files backed exclusively by the uploader's connected cloud account. */
export default function ProjectFilesPage() {
  const router = useRouter();
  const params = useParams();
  const projectId = getSingleParam(params.projectId);
  const state = useAppStore();
  const { refetch } = useProjectFiles(projectId);
  useProjectTasks(projectId);
  const [connections, setConnections] = useState<StorageConnection[]>([]);
  const [provider, setProvider] = useState<string>('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [sharingFile, setSharingFile] = useState<FileItem | null>(null);
  const [accessFile, setAccessFile] = useState<FileItem | null>(null);
  const closeAccess = useCallback(() => setAccessFile(null), []);

  useEffect(() => {
    fetch('/api/storage/connections')
      .then(async (response) => {
        if (!response.ok) throw new Error('Could not load connected storage');
        const data = await response.json() as { connections?: StorageConnection[] };
        const available = data.connections ?? [];
        setConnections(available);
        setProvider((current) => current || (available[0] ? providerDetails[available[0].provider].slug : ''));
      })
      .catch(() => toast.error('Could not load connected storage'));
  }, []);

  if (!projectId) notFound();

  const files = state.filesByProject[projectId] ?? [];
  const tasks = state.tasksByProject[projectId] ?? [];

  const handleRemove = useCallback(async (fileId: string) => {
    try {
      const response = await fetch('/api/files/' + fileId, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? 'Delete failed');
      await refetch();
      toast.success('File removed from connected storage');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to remove file');
    }
  }, [refetch]);

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <span className="text-xs text-muted-foreground">Connected storage</span>
        {connections.length > 0 ? (
          <select
            value={provider}
            onChange={(event) => setProvider(event.target.value)}
            className="cursor-pointer rounded-lg border border-border bg-card px-2.5 py-[7px]"
          >
            {connections.map((connection) => {
              const details = providerDetails[connection.provider];
              return <option key={connection.provider} value={details.slug}>{details.label} · {connection.providerEmail ?? 'Connected'}</option>;
            })}
          </select>
        ) : (
          <button type="button" onClick={() => router.push(routes.settings())} className="cursor-pointer rounded-lg border border-border bg-card px-2.5 py-[7px] text-xs font-semibold text-foreground">
            Connect storage
          </button>
        )}
      </div>
      <FilesView
        files={files}
        tasks={tasks}
        onAttachClick={() => setPickerOpen(true)}
        onRemove={handleRemove}
        onLink={(fileId, linkedTaskId) => state.linkFile(projectId, fileId, linkedTaskId)}
        onViewFile={(fileId) => router.push(routes.file(projectId, fileId))}
        onShareFile={(file) => setSharingFile(file)}
        onManageAccess={(file) => setAccessFile(file)}
      />

      <CloudFilePickerModal
        projectId={projectId}
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onFileAttached={() => {
          refetch();
        }}
      />

      {accessFile && (
        <FileAccessModal
          projectId={projectId}
          fileId={accessFile.id}
          fileName={accessFile.name}
          uploadedById={accessFile.uploadedBy}
          onClose={closeAccess}
          onSaved={() => { refetch(); }}
        />
      )}

      {sharingFile && (
        <ShareFileModal
          fileId={sharingFile.id}
          fileName={sharingFile.name}
          isOpen={!!sharingFile}
          onClose={() => setSharingFile(null)}
        />
      )}
    </div>
  );
}
