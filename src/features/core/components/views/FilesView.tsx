'use client';

import React, { useRef, useState, useCallback } from 'react';
import { Cloud, Trash2, Paperclip, ExternalLink, Share2, Eye, Lock, Users } from 'lucide-react';
import { fmtSize, fmtDate, extOf, type Task, type FileItem } from '@/features/core/model';
import { Avatar, SectionHeader, FileThumbnail, useMemberDirectory } from '../ui';
import { useViewport, useHasHover } from '../../hooks/useViewport';
import { cn } from '@/lib/utils';

/** Mobile 44px-target ghost action button (preview / open / share / remove). */
const MOBILE_FILE_ACTION =
  'flex min-h-11 min-w-11 cursor-pointer items-center justify-center border-0 bg-transparent p-1.5 text-muted-foreground';

/** Hover-revealed overlay button shared by the three thumbnail overlays. */
const OVERLAY_ACTION =
  'absolute flex h-7 w-7 items-center justify-center rounded-lg border-0 bg-[rgba(0,0,0,0.45)] cursor-pointer text-white transition-opacity duration-150';

export function FilesView({
  files,
  tasks,
  onAttachClick,
  onRemove,
  onLink,
  onViewFile,
  onShareFile,
  onManageAccess,
}: {
  files: FileItem[];
  tasks: Task[];
  onAttachClick?: () => void;
  onRemove: (id: string) => void;
  onLink: (id: string, taskId: string) => void;
  onViewFile: (id: string) => void;
  onShareFile?: (file: FileItem) => void;
  /** Open "Who can see this file". */
  onManageAccess?: (file: FileItem) => void;
}) {
  const { isMobile } = useViewport();
  const { lookup: lookupMember } = useMemberDirectory();
  /* Touch devices never hover — hover-revealed card actions must be always visible there. */
  const canHover = useHasHover();

  /* Track hover state for desktop cards */
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const handleMouseEnter = useCallback((id: string) => setHoveredId(id), []);
  const handleMouseLeave = useCallback(() => setHoveredId(null), []);

  function handleOpenFile(f: FileItem, e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    if (f.url) {
      window.open(f.url, '_blank', 'noopener,noreferrer');
    } else {
      onViewFile(f.id);
    }
  }

  const attachBtn = (
    <button
      onClick={onAttachClick}
      className={cn(
        'flex items-center gap-1.5 rounded-btn border-0 bg-primary text-[13px] font-semibold text-white cursor-pointer shadow-[0_1px_3px_rgba(254,128,41,0.3)]',
        isMobile ? 'px-3.5 py-[9px]' : 'px-3.5 py-2',
      )}
    >
      <Cloud size={16} /> {isMobile ? 'Attach' : 'Attach from Cloud Drive'}
    </button>
  );

  /* ---------- Empty state ---------- */
  if (files.length === 0) {
    return (
      <div>
        <SectionHeader title="Files" subtitle="0 connected files in this project" right={attachBtn} />
        <div className="p-12 text-center text-sm text-muted-foreground">
          <Cloud size={36} className="mb-3 inline-block text-border" />
          <div className="mb-1 font-semibold text-foreground">No connected files yet</div>
          <div>Attach files directly from Google Drive.</div>
        </div>
      </div>
    );
  }

  /* ---------- Mobile: card layout with thumbnails ---------- */
  if (isMobile) {
    return (
      <div>
        <SectionHeader title="Files" subtitle={`${files.length} connected files`} right={attachBtn} />
        <div className="flex flex-col gap-2.5">
          {files.map(f => {
            const linkedTaskIds = f.linkedTaskIds ?? (f.linkedTaskId ? [f.linkedTaskId] : []);
            const linkedTasks = tasks.filter(task => linkedTaskIds.includes(task.id));
            const availableTasks = tasks.filter(task => !linkedTaskIds.includes(task.id));
            return (
              <div key={f.id} className="overflow-hidden rounded-xl border border-border bg-card">
                {/* Thumbnail row */}
                <div className="flex gap-3 p-3">
                  <FileThumbnail name={f.name} thumbnailUrl={f.thumbnailUrl} size="md" />
                  <div className="flex min-w-0 flex-1 flex-col justify-center">
                    <div className="mb-[3px] flex min-w-0 items-center gap-1 text-sm font-semibold">
                      {f.visibility === 'RESTRICTED' && <Lock size={12} className="shrink-0 text-muted-foreground" aria-label="Only chosen members can see this file" />}
                      <span className="truncate">{f.name}</span>
                    </div>
                    <div className="text-xs text-muted-foreground">{fmtSize(f.size)} · {fmtDate(f.uploadedAt)}</div>
                    {linkedTasks.length > 0 && (
                      <div className="mt-[3px] truncate text-[11px] text-primary">
                        <Paperclip size={10} className="mr-[3px] inline align-[-1px]" />
                        {linkedTasks.length === 1 ? linkedTasks[0].name : `${linkedTasks.length} linked tasks`}
                      </div>
                    )}
                  </div>
                  <div className="flex gap-0.5 self-start">
                    <button onClick={(e) => { e.stopPropagation(); onViewFile(f.id); }} className={MOBILE_FILE_ACTION} title="Preview file"><Eye size={16} /></button>
                    <button onClick={(e) => handleOpenFile(f, e)} className={MOBILE_FILE_ACTION} title="Open in Cloud Drive"><ExternalLink size={16} /></button>
                    {onManageAccess && (
                      <button onClick={(e) => { e.stopPropagation(); onManageAccess(f); }} className={MOBILE_FILE_ACTION} title="Who can see this file" aria-label="Who can see this file"><Users size={16} /></button>
                    )}
                    {onShareFile && (
                      <button onClick={(e) => { e.stopPropagation(); onShareFile(f); }} className={MOBILE_FILE_ACTION} title="Share in Provider"><Share2 size={16} /></button>
                    )}
                    <button onClick={() => onRemove(f.id)} className={MOBILE_FILE_ACTION} title="Remove Reference"><Trash2 size={16} /></button>
                  </div>
                </div>
                {/* Footer: uploader + link task */}
                <div className="flex items-center gap-2 px-3 pb-2.5">
                  <Avatar id={f.uploadedBy} size={18} />
                  <span className="text-xs text-muted-foreground">{lookupMember(f.uploadedBy)?.name.split(' ')[0]}</span>
                  {availableTasks.length > 0 && (
                    <select value="" onChange={e => { if (e.target.value) onLink(f.id, e.target.value); }} className="ml-auto max-w-[120px] cursor-pointer rounded-lg border border-border px-1.5 py-1 text-[11px]"><option value="">Link task...</option>{availableTasks.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  /* ---------- Desktop: grid of thumbnail cards ---------- */
  return (
    <div>
      <SectionHeader title="Files" subtitle={`${files.length} connected files in this project`} right={attachBtn} />
      {/* Thumbnail grid */}
      <div className="mb-5 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3.5">
        {files.map(f => {
          const linkedTaskIds = f.linkedTaskIds ?? (f.linkedTaskId ? [f.linkedTaskId] : []);
          const linkedTasks = tasks.filter(task => linkedTaskIds.includes(task.id));
          const availableTasks = tasks.filter(task => !linkedTaskIds.includes(task.id));
          const isHovered = hoveredId === f.id;
          /* On touch hardware the hover state can never activate, so the card
             actions render permanently: same visual, no mouse required. */
          const actionsVisible = isHovered || !canHover;
          return (
            <div
              key={f.id}
              onClick={() => onViewFile(f.id)}
              onMouseEnter={() => handleMouseEnter(f.id)}
              onMouseLeave={handleMouseLeave}
              className={cn(
                'cursor-pointer overflow-hidden rounded-xl border border-border bg-card transition-shadow duration-150',
                isHovered ? 'shadow-[0_4px_12px_rgba(0,0,0,0.08)]' : 'shadow-[0_1px_3px_rgba(0,0,0,0.04)]',
              )}
            >
              {/* Thumbnail area */}
              <div className="relative aspect-[16/10] overflow-hidden bg-muted">
                <FileThumbnail name={f.name} thumbnailUrl={f.thumbnailUrl} size="lg" rounded={0} />
                {/* Eye preview icon overlay (bottom-left, visible on hover) */}
                <div className={cn(
                  'pointer-events-none absolute bottom-2 left-2 flex h-7 w-7 items-center justify-center rounded-lg bg-[rgba(0,0,0,0.45)] text-white transition-opacity duration-150',
                  actionsVisible ? 'opacity-100' : 'opacity-0',
                )}>
                  <Eye size={14} />
                </div>
                {/* Delete button overlay (top-right, visible on hover) */}
                <button
                  onClick={(e) => { e.stopPropagation(); onRemove(f.id); }}
                  className={cn(OVERLAY_ACTION, 'top-2 right-2', actionsVisible ? 'opacity-100' : 'opacity-0')}
                  title="Remove file reference"
                >
                  <Trash2 size={14} />
                </button>
                {/* Open in cloud provider button overlay (top-left, visible on hover) */}
                <button
                  onClick={(e) => { e.stopPropagation(); handleOpenFile(f, e); }}
                  className={cn(OVERLAY_ACTION, 'top-2 left-2', actionsVisible ? 'opacity-100' : 'opacity-0')}
                  title="Open original file in Cloud Drive"
                >
                  <ExternalLink size={14} />
                </button>
              </div>
              {/* Info area */}
              <div className="px-3.5 pt-3 pb-2.5">
                <div className="mb-1 flex min-w-0 items-center gap-1 text-[13.5px] font-semibold">
                  {f.visibility === 'RESTRICTED' && <Lock size={12} className="shrink-0 text-muted-foreground" aria-label="Only chosen members can see this file" />}
                  <span className="truncate">{f.name}</span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Avatar id={f.uploadedBy} size={18} />
                    <span className="text-xs text-muted-foreground">{lookupMember(f.uploadedBy)?.name.split(' ')[0]}</span>
                    <span className="text-xs text-border">·</span>
                    <span className="text-xs text-muted-foreground">{fmtSize(f.size)}</span>
                  </div>
                  <span className="text-[11.5px] text-muted-foreground">{fmtDate(f.uploadedAt)}</span>
                </div>
                {onManageAccess && (
                  <button
                    onClick={(e) => { e.stopPropagation(); onManageAccess(f); }}
                    className="mt-2 flex w-full cursor-pointer items-center justify-center gap-1 rounded-md border border-border bg-gray-wash px-2 py-[5px] text-[11.5px] text-muted-foreground"
                  >
                    {f.visibility === 'RESTRICTED' ? <Lock size={12} /> : <Users size={12} />}
                    {f.visibility === 'RESTRICTED' ? 'Only chosen members' : 'Everyone on this project'}
                  </button>
                )}
                {onShareFile && (
                  <button
                    onClick={(e) => { e.stopPropagation(); onShareFile(f); }}
                    className="mt-2 flex w-full cursor-pointer items-center justify-center gap-1 rounded-md border border-border bg-gray-wash px-2 py-[5px] text-[11.5px] text-muted-foreground"
                  >
                    <Share2 size={12} /> Share in Cloud Provider
                  </button>
                )}
                {linkedTasks.length > 0 && (
                  <div className="mt-2 flex items-center gap-1 truncate text-[11.5px] text-primary">
                    <Paperclip size={11} /> {linkedTasks.length === 1 ? linkedTasks[0].name : `${linkedTasks.length} linked tasks`}
                  </div>
                )}
                {/* Inline link task select */}
                {availableTasks.length > 0 && (
                  <select value="" onChange={e => { if (e.target.value) onLink(f.id, e.target.value); }} className="mt-2 w-full cursor-pointer rounded-lg border border-border px-2 py-[5px] text-[11.5px] text-muted-foreground"><option value="">Link to another task...</option>{availableTasks.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
