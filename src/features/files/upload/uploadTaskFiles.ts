import { MAX_FILES_PER_UPLOAD, uploadProblem } from '@/shared/files/upload-rules';

/**
 * Browser-side upload of files to a task, shared by the task panel, the
 * new-task form and the grid toolbar so they validate and report the same
 * way. Callers decide how to show the outcome (toasts, inline text).
 */

interface StorageConnection {
  provider: 'GOOGLE_DRIVE';
}

/** Provider slug used by the upload API for each connected provider. */
const PROVIDER_SLUG: Record<StorageConnection['provider'], string> = {
  GOOGLE_DRIVE: 'google-drive',
};

/** The provider uploads go to, or null when no storage is connected. */
export async function fetchUploadProvider(): Promise<string | null> {
  try {
    const response = await fetch('/api/storage/connections');
    if (!response.ok) return null;
    const data = await response.json() as { connections?: StorageConnection[] };
    const first = data.connections?.[0];
    return first ? PROVIDER_SLUG[first.provider] : null;
  } catch {
    return null;
  }
}

/** The file record the upload API returns (only the fields callers use). */
export interface UploadedFileRecord {
  id: string;
  projectId: string;
  name: string;
  size: number;
  uploadedById?: string;
  uploadedAt: string;
  taskId: string | null;
  taskLinks?: { taskId: string }[];
  thumbnailUrl?: string | null;
}

export interface UploadOutcome {
  uploaded: UploadedFileRecord[];
  failed: { name: string; reason: string }[];
}

/**
 * Upload files one at a time. A failure on one file does not stop the rest;
 * every failure is reported with a readable reason.
 */
export async function uploadTaskFiles(
  projectId: string,
  taskId: string,
  files: readonly File[],
  provider: string,
): Promise<UploadOutcome> {
  const outcome: UploadOutcome = { uploaded: [], failed: [] };
  if (files.length > MAX_FILES_PER_UPLOAD) {
    outcome.failed.push({ name: `${files.length} files`, reason: `You can upload up to ${MAX_FILES_PER_UPLOAD} files at a time.` });
    return outcome;
  }

  // Sequential on purpose: each file streams through the server to the
  // drive, so one at a time keeps memory use and provider limits predictable.
  for (const file of files) {
    const problem = uploadProblem(file);
    if (problem) {
      outcome.failed.push({ name: file.name, reason: problem });
      continue;
    }
    try {
      const form = new FormData();
      form.set('provider', provider);
      form.set('taskId', taskId);
      form.set('file', file);
      const response = await fetch(`/api/projects/${projectId}/files/upload`, { method: 'POST', body: form });
      const data = await response.json().catch(() => ({})) as { file?: UploadedFileRecord; error?: string };
      if (!response.ok || !data.file) throw new Error(data.error ?? 'Upload failed');
      outcome.uploaded.push(data.file);
    } catch (error) {
      outcome.failed.push({ name: file.name, reason: error instanceof Error ? error.message : 'Upload failed' });
    }
  }
  return outcome;
}
