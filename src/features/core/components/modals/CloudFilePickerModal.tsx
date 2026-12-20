'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { X, Search, Cloud, RefreshCw, ExternalLink, Paperclip, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useViewport } from '../../hooks/useViewport';
import { GooglePickerButton } from './GooglePickerButton';

interface ProviderFileItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  webUrl?: string;
  thumbnailUrl?: string;
  ownerEmail?: string;
  modifiedAt?: string;
}

interface StorageConnection {
  provider: 'GOOGLE_DRIVE' | 'ONEDRIVE' | 'DROPBOX';
  providerEmail: string | null;
}

interface CloudFilePickerModalProps {
  projectId: string;
  taskId?: string | null;
  isOpen: boolean;
  onClose: () => void;
  onFileAttached: () => void | Promise<void>;
  inline?: boolean;
}

const PROVIDER_NAMES: Record<string, string> = {
  'google-drive': 'Google Drive',
  'onedrive': 'OneDrive',
  'dropbox': 'Dropbox',
};

/**
 * Providers currently enabled in the product.
 * Only Google Drive is active — OneDrive and Dropbox are deferred until
 * their adapters are fully implemented. Hiding them prevents users from
 * hitting unsupported-provider errors.
 */
const ENABLED_PROVIDERS: ReadonlyArray<string> = ['google-drive'];

/**
 * CloudFilePickerModal — lets the user attach files from connected cloud
 * storage providers.
 *
 * For Google Drive, this opens the native Google Picker (the correct way
 * to browse the full Drive while keeping the `drive.file` scope). The
 * Picker grants per-file access — no need for the restricted `drive` scope.
 *
 * For other providers (OneDrive, Dropbox), the modal uses server-side
 * listing via /api/storage/files.
 */
export function CloudFilePickerModal({
  projectId,
  taskId,
  isOpen,
  onClose,
  onFileAttached,
  inline = false,
}: CloudFilePickerModalProps) {
  const { isMobile } = useViewport();
  const [connections, setConnections] = useState<StorageConnection[]>([]);
  const [activeProvider, setActiveProvider] = useState<string>('google-drive');
  const [query, setQuery] = useState<string>('');
  const [files, setFiles] = useState<ProviderFileItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [attachingId, setAttachingId] = useState<string | null>(null);
  const [connected, setConnected] = useState<boolean>(true);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [googleDriveIssue, setGoogleDriveIssue] = useState<string | null>(null);

  const beginStorageOAuth = useCallback((providerSlug: string) => {
    const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const authorizeUrl = new URL(
      `/api/storage/connections/${providerSlug}/authorize`,
      window.location.origin,
    );
    authorizeUrl.searchParams.set('returnTo', returnTo);
    // OAuth requires a document navigation so the browser can follow the
    // server redirect to Google's account chooser.
    window.location.assign(authorizeUrl.toString());
  }, []);

  const reconnectGoogleDrive = useCallback(() => {
    beginStorageOAuth('google-drive');
  }, [beginStorageOAuth]);

  // Check connected storage accounts.
  const loadConnections = useCallback(async () => {
    try {
      const res = await fetch('/api/storage/connections');
      if (!res.ok) return;
      const data = (await res.json()) as { connections?: StorageConnection[] };
      setConnections(data.connections ?? []);
    } catch {
      // Ignore network errors.
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadConnections();

      const currentUrl = new URL(window.location.href);
      if (currentUrl.searchParams.get('storage') === 'connected') {
        toast.success('Google Drive connected. You can now choose your files.');
        currentUrl.searchParams.delete('storage');
        window.history.replaceState(null, '', `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`);
      }
    }
  }, [isOpen, loadConnections]);

  // Fetch files from provider — ONLY for non-Google-Drive providers.
  // Google Drive uses the Google Picker (see GooglePickerButton).
  const fetchProviderFiles = useCallback(
    async (providerSlug: string, searchQuery: string) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const url = `/api/storage/files?provider=${encodeURIComponent(providerSlug)}&query=${encodeURIComponent(searchQuery)}`;
        const res = await fetch(url);
        const data = await res.json();

        if (!res.ok) {
          setConnected(false);
          setErrorMessage(data.error ?? 'Failed to connect to storage provider.');
          setFiles([]);
          return;
        }

        if (data.connected === false) {
          setConnected(false);
          setAccountEmail(null);
          setFiles([]);
        } else {
          setConnected(true);
          setAccountEmail(data.accountEmail ?? null);
          setFiles(data.files ?? []);
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Error fetching provider files');
        setFiles([]);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // Only fetch files automatically for non-Google-Drive providers.
  // Google Drive uses the Picker button — no auto-fetch.
  useEffect(() => {
    if (isOpen && activeProvider !== 'google-drive') {
      const timer = setTimeout(() => {
        fetchProviderFiles(activeProvider, query);
      }, 250);
      return () => clearTimeout(timer);
    }
    // For Google Drive, reset the file list (Picker is the entry point).
    if (isOpen && activeProvider === 'google-drive') {
      setFiles([]);
      setErrorMessage(null);
      setConnected(true);
    }
  }, [isOpen, activeProvider, query, fetchProviderFiles]);

  /** Attach one provider file and return its persisted display name. */
  const handleAttachByProviderFileId = useCallback(
    async (provider: string, providerFileId: string) => {
      setAttachingId(providerFileId);
      try {
        const res = await fetch(`/api/projects/${projectId}/files/attach`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider,
            providerFileId,
            taskId: taskId ?? null,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? 'Failed to attach file');

        return data.file?.name ?? 'file';
      } catch (err) {
        throw err instanceof Error ? err : new Error('Could not attach file');
      } finally {
        setAttachingId(null);
      }
    },
    [projectId, taskId, onFileAttached, onClose],
  );

  /** Attach Picker selections sequentially so multi-select has one clear result. */
  const handleGooglePickerFilesSelected = useCallback(
    async (selectedFiles: Array<{ providerFileId: string; name: string; mimeType: string }>) => {
      const uniqueFiles = Array.from(
        new Map(selectedFiles.map((file) => [file.providerFileId, file])).values(),
      );
      if (uniqueFiles.length === 0) return;

      setGoogleDriveIssue(null);
      const attached: string[] = [];
      const failed: Array<{ name: string; message: string }> = [];

      for (const file of uniqueFiles) {
        try {
          attached.push(await handleAttachByProviderFileId('google-drive', file.providerFileId));
        } catch (error) {
          failed.push({
            name: file.name,
            message: error instanceof Error ? error.message : 'Could not attach file',
          });
        }
      }

      if (attached.length > 0) {
        await Promise.resolve(onFileAttached());
        toast.success(
          attached.length === 1
            ? `Attached "${attached[0]}" from Google Drive`
            : `Attached ${attached.length} files from Google Drive`,
        );
      }

      if (failed.length > 0) {
        const message = failed.length === 1
          ? `${failed[0].name}: ${failed[0].message}`
          : `${failed.length} files could not be attached. ${failed[0].name}: ${failed[0].message}`;
        setGoogleDriveIssue(message);
        toast.error('Some Google Drive files were not attached', { description: message });
        return;
      }

      onClose();
    },
    [handleAttachByProviderFileId, onFileAttached, onClose],
  );

  /** Attach a file from the non-Google-Drive provider list. */
  const handleAttach = async (fileItem: ProviderFileItem) => {
    try {
      const attachedName = await handleAttachByProviderFileId(activeProvider, fileItem.id);
      toast.success(`Attached "${attachedName}" from ${PROVIDER_NAMES[activeProvider]}`);
      await Promise.resolve(onFileAttached());
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not attach file');
    }
  };

  const handleConnectOAuth = () => {
    beginStorageOAuth(activeProvider);
  };

  if (!isOpen) return null;

  const isGoogleDrive = activeProvider === 'google-drive';
  const googleDriveConnected = connections.some((c) => c.provider === 'GOOGLE_DRIVE');

  return (
    <div
      className={cn(
        'flex items-center justify-center',
        inline
          ? 'relative inset-auto bg-gray-wash'
          : 'fixed inset-0 z-[60] bg-[rgba(31,33,36,0.5)] backdrop-blur-[4px]',
        !inline && (isMobile ? 'p-3' : 'p-6'),
      )}
    >
      <div
        className={cn(
          'flex w-full max-w-full flex-col overflow-hidden bg-card shadow-[0_20px_40px_rgba(0,0,0,0.15)]',
          inline ? 'max-h-none rounded-btn' : 'max-h-[90vh] w-[720px] rounded-2xl',
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Cloud size={20} className="text-primary" />
            <div>
              <div className="text-base font-bold text-foreground">
                Attach Connected File
              </div>
              <div className="text-xs text-muted-foreground">
                Link files directly from your cloud drive — no copies stored in Swifter Manager
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border-0 bg-line-soft text-muted-foreground"
          >
            <X size={18} />
          </button>
        </div>

        {/* Toolbar: Provider Selector */}
        <div
          className={cn(
            'flex gap-2.5 border-b border-border bg-gray-wash px-5 py-3',
            isMobile ? 'flex-col items-stretch' : 'items-center',
          )}
        >
          {/* Provider Tabs — only show enabled providers */}
          <div className="flex gap-1.5">
            {ENABLED_PROVIDERS.map((pSlug) => {
              const isSelected = activeProvider === pSlug;
              return (
                <button
                  key={pSlug}
                  onClick={() => setActiveProvider(pSlug)}
                  className={cn(
                    'flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs',
                    isSelected
                      ? 'border-[1.5px] border-primary bg-accent font-semibold text-primary'
                      : 'border border-border bg-card font-medium text-foreground',
                  )}
                >
                  {PROVIDER_NAMES[pSlug]}
                </button>
              );
            })}
          </div>

          {/* Search Box — only for non-Google-Drive providers */}
          {!isGoogleDrive && (
            <div className="relative flex-1">
              <Search
                size={15}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="text"
                placeholder={`Search ${PROVIDER_NAMES[activeProvider]} files...`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full rounded-lg border border-border py-[7px] pl-8 pr-2.5 text-[13px] outline-none"
              />
            </div>
          )}
        </div>

        {/* Content Area */}
        <div className="min-h-[280px] flex-1 overflow-y-auto p-5">

          {/* ===== GOOGLE DRIVE: Picker button ===== */}
          {isGoogleDrive && (
            <div className="px-5 py-9 text-center">
              {googleDriveConnected ? (
                <>
                  <Cloud size={40} className="mb-3 text-primary" />
                  <div className="mb-1.5 text-base font-semibold text-foreground">
                    Attach from Google Drive
                  </div>
                  <div className="mx-auto mb-5 max-w-[420px] text-[13px] text-muted-foreground">
                    Click below to open the Google Drive file picker. Browse your full Drive,
                    select a file, and Swifter Manager will attach it by reference — no copies stored.
                  </div>
                  {googleDriveIssue && (
                    <div
                      className="mx-auto mb-4 max-w-[560px] rounded-btn border border-primary bg-accent px-3.5 py-3 text-left text-[13px] text-foreground"
                    >
                      <div className="mb-1 font-bold text-primary">Reconnect Google Drive</div>
                      <div className="mb-2">{googleDriveIssue}</div>
                      <button
                        onClick={reconnectGoogleDrive}
                        className="cursor-pointer rounded-lg border-0 bg-primary px-3 py-[7px] text-xs font-semibold text-white"
                      >
                        Reconnect / choose account
                      </button>
                    </div>
                  )}
                  <GooglePickerButton
                    onFilesSelected={handleGooglePickerFilesSelected}
                    onStatusChange={(status) => setGoogleDriveIssue(status?.type === 'error' ? status.message : null)}
                    disabled={!!attachingId}
                  />
                  {attachingId && (
                    <div className="mt-3 text-xs text-muted-foreground">
                      Attaching file from Google Drive...
                    </div>
                  )}
                </>
              ) : (
                <>
                  <AlertCircle size={36} className="mb-3 text-primary" />
                  <div className="mb-1.5 text-base font-semibold">
                    Connect your Google Drive account
                  </div>
                  <div className="mx-auto mb-4 max-w-[400px] text-[13px] text-muted-foreground">
                    Swifter Manager does not upload or copy your files. Authorize access to attach and
                    open files directly from your personal drive.
                  </div>
                  <button
                    onClick={handleConnectOAuth}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg border-0 bg-primary px-4.5 py-[9px] text-[13px] font-semibold text-white"
                  >
                    Connect Google Drive
                  </button>
                </>
              )}
            </div>
          )}

          {/* ===== NON-GOOGLE-DRIVE: Custom file list ===== */}
          {!isGoogleDrive && (
            <>
              {/* Not Connected State */}
              {!connected && (
                <div className="px-5 py-9 text-center">
                  <AlertCircle size={36} className="mb-3 text-primary" />
                  <div className="mb-1.5 text-base font-semibold">
                    Connect your {PROVIDER_NAMES[activeProvider]} account
                  </div>
                  <div className="mx-auto mb-4 max-w-[400px] text-[13px] text-muted-foreground">
                    Swifter Manager does not upload or copy your files. Authorize access to attach and
                    open files directly from your personal drive.
                  </div>
                  <div className="flex items-center justify-center gap-2.5">
                    <button
                      onClick={handleConnectOAuth}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-lg border-0 bg-primary px-4.5 py-[9px] text-[13px] font-semibold text-white"
                    >
                      Connect {PROVIDER_NAMES[activeProvider]}
                    </button>
                    <a
                      href="/settings"
                      className="inline-flex items-center rounded-lg bg-line-soft px-4.5 py-[9px] text-[13px] font-semibold text-foreground no-underline"
                    >
                      Workspace Settings
                    </a>
                  </div>
                </div>
              )}

              {/* Loading State */}
              {connected && loading && (
                <div className="px-5 py-12 text-center text-muted-foreground">
                  <RefreshCw className="mb-2 animate-spin" size={24} />
                  <div>Fetching files from {PROVIDER_NAMES[activeProvider]}...</div>
                </div>
              )}

              {/* Error State */}
              {connected && !loading && errorMessage && (
                <div
                  className="rounded-btn border border-red bg-red-soft p-4 text-[13px] text-red-deep"
                >
                  <div className="mb-1 font-semibold">Connection Error</div>
                  <div>{errorMessage}</div>
                  <button
                    onClick={handleConnectOAuth}
                    className="mt-2.5 cursor-pointer rounded-md border-0 bg-red px-3 py-1.5 text-xs text-white"
                  >
                    Reconnect Account
                  </button>
                </div>
              )}

              {/* File List */}
              {connected && !loading && !errorMessage && files.length > 0 && (
                <div className="flex flex-col gap-2">
                  {files.map((file) => {
                    const isAttaching = attachingId === file.id;
                    return (
                      <div
                        key={file.id}
                        className="flex items-center justify-between rounded-btn border border-border bg-card px-3.5 py-2.5 transition-colors duration-150"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          {file.thumbnailUrl ? (
                            <img
                              src={file.thumbnailUrl}
                              alt={file.name}
                              className="h-9 w-9 rounded-md object-cover"
                            />
                          ) : (
                            <div
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-line-soft text-muted-foreground"
                            >
                              <Paperclip size={18} />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div
                              className="truncate text-[13.5px] font-semibold text-foreground"
                            >
                              {file.name}
                            </div>
                            <div className="mt-0.5 text-[11.5px] text-muted-foreground">
                              {file.size ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : 'Cloud file'}
                              {file.ownerEmail ? ` · ${file.ownerEmail}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="ml-3 flex items-center gap-2">
                          {file.webUrl && (
                            <a
                              href={file.webUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs text-muted-foreground no-underline"
                            >
                              View <ExternalLink size={12} />
                            </a>
                          )}
                          <button
                            onClick={() => handleAttach(file)}
                            disabled={isAttaching}
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-md border-0 bg-primary px-3.5 py-1.5 text-xs font-semibold text-white',
                              isAttaching ? 'cursor-not-allowed' : 'cursor-pointer',
                            )}
                          >
                            {isAttaching ? 'Attaching...' : 'Attach Reference'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Empty Search Result */}
              {connected && !loading && !errorMessage && files.length === 0 && (
                <div className="px-5 py-12 text-center text-muted-foreground">
                  <Search size={28} className="mb-2 opacity-50" />
                  <div className="text-sm font-medium">
                    {query ? `No files matching "${query}"` : `No files found in ${PROVIDER_NAMES[activeProvider]}`}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
