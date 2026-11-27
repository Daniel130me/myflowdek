'use client';

import React from 'react';
import { X, ArrowLeft, ExternalLink, Paperclip, ChevronLeft, ChevronRight, Cloud, FileText, Image as ImageIcon, File } from 'lucide-react';
import { fmtSize, fmtDate, extOf, type FileItem, type Task } from '@/features/flowdeck/model';
import { dataColorStyle } from '@/features/flowdeck/model/palette';
import { cn } from '@/lib/utils';
import { Avatar } from '../ui/Avatar';
import { FileThumbnail } from '../ui/FileThumbnail';
import { useMemberDirectory } from '../ui';
import { useViewport } from '../../hooks/useViewport';
import { DocumentWorkspace } from '@/app/(product)/projects/[projectId]/documents/DocumentWorkspace';

/* Extension -> colour tint for the type badge */
const EXT_COLORS: Record<string, string> = {
  pdf: '#E53E3E',
  fig: '#A259FF',
  xlsx: '#16A34A',
  xls: '#16A34A',
  csv: '#16A34A',
  docx: '#2563EB',
  doc: '#2563EB',
  png: '#0891B2',
  jpg: '#0891B2',
  jpeg: '#0891B2',
  svg: '#0891B2',
  pptx: '#D97706',
  ppt: '#D97706',
};

function getExtColor(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return EXT_COLORS[ext] || '#6B7280';
}

/**
 * Google-native document MIME types. These cannot be rendered in an iframe
 * via a direct URL — they must be opened in Google Drive's native UI.
 */
const GOOGLE_NATIVE_MIME_TYPES = new Set([
  'application/vnd.google-apps.document',
  'application/vnd.google-apps.spreadsheet',
  'application/vnd.google-apps.presentation',
  'application/vnd.google-apps.drawing',
  'application/vnd.google-apps.form',
  'application/vnd.google-apps.site',
]);

const FLOWDEK_EDITABLE_MIME_TYPES = new Set([
  'application/vnd.google-apps.document',
  'application/vnd.google-apps.spreadsheet',
]);

/**
 * Check if a file is a connected-provider file (e.g. Google Drive).
 * Connected files are provider-hosted and must NOT be iframed via the
 * Flowdek download endpoint.
 */
function isConnectedFile(file: FileItem): boolean {
  return !!file.storageProvider;
}

/**
 * Check if a file is a Google-native document (Docs, Sheets, Slides, etc.)
 * that cannot be rendered in an iframe and must be opened in Google Drive.
 */
function isGoogleNativeDoc(file: FileItem): boolean {
  return GOOGLE_NATIVE_MIME_TYPES.has(file.mimeType ?? '');
}

/**
 * Check if a file type can be previewed in an iframe.
 * Only legacy R2/local files with a direct URL can be iframed.
 * Connected-provider files are never iframed (they return metadata JSON
 * from the download endpoint, not file bytes).
 */
function canIframe(file: FileItem): boolean {
  // Connected-provider files must NEVER be iframed via Flowdek.
  if (isConnectedFile(file)) return false;
  // Legacy/local files with a URL can be iframed.
  return !!file.url;
}

/** Google Drive provides a dedicated embeddable preview for provider-hosted files. */
function googleDrivePreviewUrl(file: FileItem): string | null {
  if (file.storageProvider !== 'GOOGLE_DRIVE' || !file.providerWebUrl) return null;
  const url = file.providerWebUrl;
  if (/\/edit(?:[?#].*)?$/.test(url)) return url.replace(/\/edit(?:[?#].*)?$/, '/preview');
  if (/\/view(?:[?#].*)?$/.test(url)) return url.replace(/\/view(?:[?#].*)?$/, '/preview');
  return null;
}

interface FileViewerModalProps {
  file: FileItem;
  allFiles: FileItem[];
  allTasks: Task[];
  onClose: () => void;
  onNavigateFile: (fileId: string) => void;
}

export function FileViewerModal({ file, allFiles, allTasks, onClose, onNavigateFile }: FileViewerModalProps) {
  const { isMobile } = useViewport();
  const { lookup } = useMemberDirectory();
  const ext = extOf(file.name);
  const tint = getExtColor(file.name);
  const linkedTask = file.linkedTaskId ? allTasks.find(t => t.id === file.linkedTaskId) : null;
  const uploader = lookup(file.uploadedBy);
  const uploaderName = uploader?.name ?? '';
  const currentIndex = allFiles.findIndex(f => f.id === file.id);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < allFiles.length - 1;

  const connected = isConnectedFile(file);
  const isGoogleDoc = isGoogleNativeDoc(file);
  const editableInFlowdek = file.storageProvider === 'GOOGLE_DRIVE'
    && FLOWDEK_EDITABLE_MIME_TYPES.has(file.mimeType ?? '');
  const providerPreviewUrl = googleDrivePreviewUrl(file);
  // The URL to open in the provider's native UI (e.g. Google Drive).
  // For connected files, this is the providerWebUrl. For legacy files,
  // this is the file.url (R2 presigned URL).
  const openUrl = connected ? (file.providerWebUrl ?? undefined) : file.url;

  const navBtnClasses = (disabled: boolean) => cn(
    'flex h-9 w-9 items-center justify-center rounded-btn border border-border bg-line-soft',
    disabled ? 'cursor-not-allowed text-ink-faint' : 'cursor-pointer text-foreground',
  );

  if (editableInFlowdek && file.projectId) {
    return (
      <DocumentWorkspace
        projectId={file.projectId}
        document={{
          id: file.id,
          name: file.name,
          providerWebUrl: file.providerWebUrl ?? '',
          mimeType: file.mimeType ?? null,
        }}
        contentEndpoint={`/api/files/${file.id}/content`}
        onClose={onClose}
      />
    );
  }

  /**
   * Render the connected-file preview card.
   * This is shown for all connected-provider files (Google Drive, etc.)
   * instead of an iframe. It shows file metadata and an "Open in Google
   * Drive" button.
   */
  function renderConnectedFilePreview() {
    const providerName = file.storageProvider === 'GOOGLE_DRIVE' ? 'Google Drive'
      : file.storageProvider === 'ONEDRIVE' ? 'OneDrive'
      : file.storageProvider === 'DROPBOX' ? 'Dropbox'
      : 'Cloud Drive';

    const icon = isGoogleDoc ? <FileText size={48} className="text-primary" />
      : (file.mimeType?.startsWith('image/') ? <ImageIcon size={48} className="text-primary" />
      : <File size={48} className="text-primary" />);

    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 bg-gray-wash p-8">
        <div className="flex h-24 w-24 items-center justify-center rounded-2xl border border-border bg-card">
          {icon}
        </div>
        <div className="max-w-[400px] text-center">
          <div className="mb-1 text-base font-bold text-foreground">
            {file.name}
          </div>
          <div className="mb-0.5 text-[13px] text-muted-foreground">
            {providerName} · {fmtSize(file.size)}
          </div>
          {file.mimeType && (
            <div className="text-[11px] text-ink-faint">
              {file.mimeType}
            </div>
          )}
          {isGoogleDoc && (
            <div className="mt-2 text-xs text-muted-foreground">
              This is a Google-native document. Open it in Google Drive to view and edit.
            </div>
          )}
        </div>
        {openUrl && (
          <a
            href={openUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex cursor-pointer items-center gap-2 rounded-btn bg-primary px-5 py-2.5 text-sm font-semibold text-white no-underline"
          >
            <Cloud size={16} />
            Open in {providerName}
          </a>
        )}
      </div>
    );
  }

  /** Mobile: full-screen panel */
  if (isMobile) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-card">
        {/* Header with back arrow */}
        <div className="flex shrink-0 items-center gap-2.5 border-b border-border bg-card px-4 py-3">
          <button
            onClick={onClose}
            className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-btn border-0 bg-transparent p-1.5 text-foreground"
          >
            <ArrowLeft size={20} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-bold">{file.name}</div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="rounded-md bg-(--data-color) px-1.5 py-0.5 text-[10px] font-bold tracking-[0.3px] text-white" style={dataColorStyle(tint)}>{ext}</span>
              <span className="text-xs text-muted-foreground">{fmtSize(file.size)}</span>
              <span className="text-xs text-border">·</span>
              <span className="text-xs text-muted-foreground">{fmtDate(file.uploadedAt)}</span>
              {connected && (
                <span className="text-[10px] font-semibold text-primary">
                  · {file.storageProvider === 'GOOGLE_DRIVE' ? 'Google Drive' : 'Cloud'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Content */}
        {providerPreviewUrl ? (
          <div className="flex flex-1 items-center justify-center overflow-hidden">
            <iframe src={providerPreviewUrl} title={`Preview ${file.name}`} className="h-full w-full border-0" />
          </div>
        ) : connected ? renderConnectedFilePreview() : canIframe(file) ? (
          <div className="flex flex-1 items-center justify-center overflow-hidden">
            <iframe src={file.url} title={file.name} className="h-full w-full border-0" />
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8">
            <FileThumbnail name={file.name} thumbnailUrl={file.thumbnailUrl} size="lg" />
            <span className="text-sm text-muted-foreground">No preview available</span>
          </div>
        )}

        {/* Bottom bar */}
        <div className="flex shrink-0 items-center gap-3 border-t border-border bg-card px-4 py-3">
          <button disabled={!hasPrev} onClick={() => onNavigateFile(allFiles[currentIndex - 1].id)} className={navBtnClasses(!hasPrev)}>
            <ChevronLeft size={18} />
          </button>
          <span className="whitespace-nowrap text-xs text-muted-foreground">{currentIndex + 1} / {allFiles.length}</span>
          <button disabled={!hasNext} onClick={() => onNavigateFile(allFiles[currentIndex + 1].id)} className={navBtnClasses(!hasNext)}>
            <ChevronRight size={18} />
          </button>
          <div className="h-5 w-px shrink-0 bg-border" />
          {openUrl && (
            <a href={openUrl} target="_blank" rel="noopener noreferrer" className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold text-primary no-underline">
              <ExternalLink size={15} /> {connected ? `Open in ${file.storageProvider === 'GOOGLE_DRIVE' ? 'Google Drive' : 'Cloud'}` : 'Open in Cloud Drive'}
            </a>
          )}
          {linkedTask && (
            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden text-xs text-muted-foreground">
              <Paperclip size={12} className="shrink-0" />
              <span className="truncate">{linkedTask.name}</span>
            </div>
          )}
          <div className="ml-auto flex items-center gap-1.5">
            <Avatar id={file.uploadedBy} size={20} />
            <span className="whitespace-nowrap text-xs text-muted-foreground">{uploaderName.split(' ')[0]}</span>
          </div>
        </div>
      </div>
    );
  }

  /** Desktop: centered modal */
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div
        onClick={onClose}
        className="absolute inset-0 bg-[rgba(31,33,36,0.5)] backdrop-blur-[4px]"
      />
      <div className="relative flex max-h-[calc(100dvh-64px)] w-[680px] max-w-[calc(100vw-48px)] flex-col overflow-hidden rounded-2xl bg-card shadow-[0_20px_40px_rgba(0,0,0,0.12),0_8px_16px_rgba(0,0,0,0.06)]">
        {/* Top bar */}
        <div className="flex shrink-0 items-center gap-2.5 border-b border-border bg-card px-5 py-4">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="truncate text-[15px] font-bold">{file.name}</span>
            <span className="shrink-0 rounded-lg bg-(--data-color) px-2 py-[3px] text-[11px] font-bold tracking-[0.5px] text-white" style={dataColorStyle(tint)}>{ext}</span>
            <span className="shrink-0 text-[13px] text-muted-foreground">{fmtSize(file.size)}</span>
            <span className="shrink-0 text-[13px] text-border">·</span>
            <span className="shrink-0 text-[13px] text-muted-foreground">{fmtDate(file.uploadedAt)}</span>
            {connected && (
              <span className="shrink-0 text-[11px] font-semibold text-primary">
                · {file.storageProvider === 'GOOGLE_DRIVE' ? 'Google Drive' : 'Cloud'}
              </span>
            )}
          </div>
          <button onClick={onClose} className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-btn border-0 bg-line-soft text-foreground">
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        {providerPreviewUrl ? (
          <div className="flex min-h-[65vh] flex-1 items-center justify-center overflow-hidden">
            <iframe src={providerPreviewUrl} title={`Preview ${file.name}`} className="min-h-[65vh] w-full rounded-xl border-0" />
          </div>
        ) : connected ? renderConnectedFilePreview() : canIframe(file) ? (
          <div className="flex flex-1 items-center justify-center overflow-hidden">
            <iframe src={file.url} title={file.name} className="h-full w-full rounded-xl border-0" />
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8">
            <FileThumbnail name={file.name} thumbnailUrl={file.thumbnailUrl} size="lg" />
            <span className="text-sm text-muted-foreground">No preview available</span>
          </div>
        )}

        {/* Bottom bar */}
        <div className="flex shrink-0 items-center gap-3 border-t border-border bg-card px-5 py-3.5">
          <button disabled={!hasPrev} onClick={() => onNavigateFile(allFiles[currentIndex - 1].id)} className={navBtnClasses(!hasPrev)}>
            <ChevronLeft size={18} />
          </button>
          <span className="whitespace-nowrap text-xs text-muted-foreground">{currentIndex + 1} / {allFiles.length}</span>
          <button disabled={!hasNext} onClick={() => onNavigateFile(allFiles[currentIndex + 1].id)} className={navBtnClasses(!hasNext)}>
            <ChevronRight size={18} />
          </button>
          <div className="h-5 w-px shrink-0 bg-border" />
          {openUrl && (
            <a href={openUrl} target="_blank" rel="noopener noreferrer" className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold text-primary no-underline">
              <ExternalLink size={15} /> {connected ? `Open in ${file.storageProvider === 'GOOGLE_DRIVE' ? 'Google Drive' : 'Cloud'}` : 'Open in Cloud Drive'}
            </a>
          )}
          {linkedTask && (
            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden text-xs text-muted-foreground">
              <Paperclip size={12} className="shrink-0" />
              <span className="truncate">{linkedTask.name}</span>
            </div>
          )}
          <div className="ml-auto flex items-center gap-1.5">
            <Avatar id={file.uploadedBy} size={20} />
            <span className="whitespace-nowrap text-xs text-muted-foreground">{uploaderName.split(' ')[0]}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
