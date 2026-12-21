'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Lock, Users, X } from 'lucide-react';
import { toast } from 'sonner';

import type { FileVisibility } from '@/features/core/model';
import { Avatar, useProjectMembers } from '../ui';
import { Modal } from '../ui/Modal';
import { useViewport } from '../../hooks/useViewport';
import { extractErrorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface FileAccessState {
  visibility: FileVisibility;
  memberIds: string[];
  canManage: boolean;
}

const OPTION_CLASSES =
  'flex w-full cursor-pointer items-start gap-3 rounded-xl border p-3 text-left transition-colors';

/**
 * "Who can see this file": the whole project, or only chosen members.
 *
 * The uploader and project owners/admins always see a restricted file, so
 * they aren't listed as choices. Members who can't manage the file get a
 * read-only view of the current setting.
 */
export function FileAccessModal({
  projectId,
  fileId,
  fileName,
  uploadedById,
  onClose,
  onSaved,
}: {
  projectId: string;
  fileId: string;
  fileName: string;
  uploadedById: string;
  onClose: () => void;
  onSaved: (visibility: FileVisibility) => void;
}) {
  const { isMobile } = useViewport();
  const { members, loading: membersLoading } = useProjectMembers(projectId);
  const [access, setAccess] = useState<FileAccessState | null>(null);
  const [visibility, setVisibility] = useState<FileVisibility>('PROJECT');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/files/${encodeURIComponent(fileId)}/access`)
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(extractErrorMessage(data, response.status));
        return data as FileAccessState;
      })
      .then(data => {
        if (cancelled) return;
        setAccess(data);
        setVisibility(data.visibility);
        setSelected(new Set(data.memberIds));
      })
      .catch(error => {
        if (cancelled) return;
        toast.error(error instanceof Error ? error.message : 'Could not load who can see this file');
        onClose();
      });
    return () => { cancelled = true; };
  }, [fileId, onClose]);

  // The uploader always has access, so they're not a choice.
  const choices = useMemo(() => members.filter(member => member.id !== uploadedById), [members, uploadedById]);
  const readOnly = access !== null && !access.canManage;

  function toggleMember(memberId: string) {
    setSelected(previous => {
      const next = new Set(previous);
      if (next.has(memberId)) next.delete(memberId); else next.add(memberId);
      return next;
    });
  }

  async function save() {
    setSaving(true);
    try {
      const response = await fetch(`/api/files/${encodeURIComponent(fileId)}/access`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visibility, memberIds: visibility === 'RESTRICTED' ? Array.from(selected) : [] }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(extractErrorMessage(data, response.status));
      toast.success(visibility === 'RESTRICTED' ? 'Only the people you chose can see this file' : 'Everyone on this project can see this file');
      onSaved(visibility);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save who can see this file');
    } finally {
      setSaving(false);
    }
  }

  const option = (value: FileVisibility, Icon: React.ElementType, title: string, detail: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={visibility === value}
      disabled={readOnly}
      onClick={() => setVisibility(value)}
      className={cn(
        OPTION_CLASSES,
        visibility === value ? 'border-primary bg-primary/5' : 'border-border bg-card',
        readOnly && 'cursor-default',
      )}
    >
      <Icon size={18} className={visibility === value ? 'text-primary' : 'text-muted-foreground'} aria-hidden="true" />
      <span>
        <span className="block text-[13.5px] font-semibold text-foreground">{title}</span>
        <span className="block text-xs text-muted-foreground">{detail}</span>
      </span>
    </button>
  );

  return (
    <Modal
      open
      onClose={onClose}
      label={`Who can see ${fileName}`}
      variant={isMobile ? 'bottom-sheet' : 'center'}
      className={isMobile ? undefined : 'w-[460px] max-w-full p-5'}
    >
      <div className="mb-1 flex items-start justify-between gap-3">
        <h3 className="m-0 text-lg">Who can see this file</h3>
        <button type="button" onClick={onClose} aria-label="Close" className="cursor-pointer border-0 bg-transparent p-1"><X size={18} /></button>
      </div>
      <p className="mb-4 mt-0 truncate text-[13px] text-muted-foreground">{fileName}</p>

      {access === null ? (
        <p className="text-[13px] text-muted-foreground">Loading…</p>
      ) : (
        <>
          <div role="radiogroup" aria-label="Who can see this file" className="flex flex-col gap-2">
            {option('PROJECT', Users, 'Everyone on this project', 'All project members can find and open it.')}
            {option('RESTRICTED', Lock, 'Only people I choose', 'You and project admins, plus the members you pick below.')}
          </div>

          {visibility === 'RESTRICTED' && (
            <div className="mt-4">
              <div className="mb-1.5 text-xs font-bold text-muted-foreground">SHARE WITH</div>
              {membersLoading ? (
                <p className="m-0 text-[13px] text-muted-foreground">Loading members…</p>
              ) : choices.length === 0 ? (
                <p className="m-0 text-[13px] text-muted-foreground">Nobody else is on this project yet.</p>
              ) : (
                <div className="flex max-h-[240px] flex-col gap-0.5 overflow-y-auto">
                  {choices.map(member => (
                    <label key={member.id} className={cn('flex min-h-10 items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px]', !readOnly && 'cursor-pointer hover:bg-muted')}>
                      <input type="checkbox" checked={selected.has(member.id)} disabled={readOnly} onChange={() => toggleMember(member.id)} />
                      <Avatar id={member.id} size={22} />
                      <span className="min-w-0 truncate">{member.name}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          {readOnly ? (
            <p className="mb-0 mt-4 text-xs text-muted-foreground">Only the person who added this file or a project admin can change this.</p>
          ) : (
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={onClose} className="cursor-pointer rounded-btn border border-border bg-card px-3.5 py-2 text-[13px] font-semibold text-foreground">Cancel</button>
              <button
                type="button"
                onClick={save}
                disabled={saving}
                className="cursor-pointer rounded-btn border-0 bg-primary px-3.5 py-2 text-[13px] font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
