'use client';

import React from 'react';
import {
  X, Trash2, UserPlus, Flag, CheckCircle2, Copy, Scissors, ClipboardPaste,
  Link2, Unlink2, Bold, Palette, Milestone, Clock, Tag as TagIcon, FileUp,
  CalendarDays, ArrowRight, FolderInput, Play,
} from 'lucide-react';
import { PRIORITY_META, STATUS_META, STATUS_ORDER, type Tag, type Project, type MemberInfo } from '@/features/flowdeck/model';
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog';
import { useViewport } from '../../hooks/useViewport';
import { dataColorStyle, PRIORITY_TEXT_CLASSES } from '@/features/flowdeck/model/palette';
import { cn } from '@/lib/utils';

/* Shared bar/popover idioms. */
const ACTION_BTN = 'relative flex shrink-0 cursor-pointer items-center justify-center rounded-btn border-0 transition-colors duration-150';
const ACTION_IDLE = 'bg-[rgba(255,255,255,0.08)] text-[#E5E7EB]';
const ACTION_ACTIVE = 'bg-[rgba(254,128,41,0.2)] text-primary';
const POPOVER_CLASSES =
  'absolute bottom-full left-0 z-50 mb-2 min-w-[180px] rounded-xl border border-border bg-card p-1.5 shadow-card-lg';
const POP_ITEM =
  'flex w-full cursor-pointer items-center gap-2 rounded-lg border-0 bg-transparent px-2.5 py-[7px] text-left text-xs font-medium';
const POPOVER_CAPTION = 'px-2.5 pt-1 pb-1.5 text-[11px] font-bold tracking-[0.5px] text-muted-foreground';
const BAR_DIVIDER = 'mx-[3px] h-5 w-px shrink-0 bg-[rgba(255,255,255,0.12)]';

/* Status fg colors (text + dot) — the tokens behind STATUS_PILL_CLASSES. */
const STATUS_TEXT_CLASSES: Record<string, string> = {
  backlog: 'text-status-backlog-fg',
  in_progress: 'text-status-progress-fg',
  review: 'text-status-review-fg',
  done: 'text-status-done-fg',
};
const STATUS_DOT_CLASSES: Record<string, string> = {
  backlog: 'bg-status-backlog-fg',
  in_progress: 'bg-status-progress-fg',
  review: 'bg-status-review-fg',
  done: 'bg-status-done-fg',
};

interface BulkActionBarProps {
  count: number;
  onClearSelection: () => void;
  onBulkAssign: (projectId: string, memberId: string) => void;
  onSetPriority: (projectId: string, priority: string) => void;
  onComplete: (projectId: string) => void;
  onDelete: (projectId: string) => void;
  onLink: (projectId: string) => void;
  onUnlink: (projectId: string) => void;
  onBold: (projectId: string) => void;
  onMilestone: (projectId: string) => void;
  onAttachFiles: (projectId: string, fileList: FileList) => void;
  /* #30: Bulk duplicate */
  onDuplicateBulk?: (projectId: string) => void;
  /* #34: Extended bulk operations */
  onBulkSetDueDate?: (projectId: string, date: string | null) => void;
  onBulkAddTag?: (projectId: string, tagId: string) => void;
  onBulkRemoveTag?: (projectId: string, tagId: string) => void;
  onBulkSetStatus?: (projectId: string, status: string) => void;
  onBulkMoveToProject?: (projectId: string, targetProjectId: string) => void;
  tags?: Tag[];
  projects?: Record<string, Project>;
  /** Real project members (sourced from `useProjectMembers`). When
   *  omitted the assign popover shows an empty state. */
  members?: MemberInfo[];
  currentProjectId: string;
}

export function BulkActionBar({
  count, onClearSelection, onBulkAssign, onSetPriority, onComplete,
  onDelete, onLink, onUnlink, onBold, onMilestone, onAttachFiles,
  onDuplicateBulk, onBulkSetDueDate, onBulkAddTag, onBulkRemoveTag, onBulkSetStatus,
  onBulkMoveToProject, tags = [], projects, members = [], currentProjectId,
}: BulkActionBarProps) {
  const { isMobile } = useViewport();
  const [showAssign, setShowAssign] = React.useState(false);
  const [showPriority, setShowPriority] = React.useState(false);
  const [showStatus, setShowStatus] = React.useState(false);
  const [showTag, setShowTag] = React.useState(false);
  // Bulk delete is confirmed (and typed) — never instant (audit H-03).
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [showDueDate, setShowDueDate] = React.useState(false);
  const [showProject, setShowProject] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);

  if (count === 0) return null;

  const closeAll = () => {
    setShowAssign(false); setShowPriority(false); setShowStatus(false);
    setShowTag(false); setShowDueDate(false); setShowProject(false);
  };

  const otherProjects = projects
    ? Object.values(projects).filter(p => p.id !== currentProjectId)
    : [];

  return (
    <div
      // Horizontal scroll keeps every action (incl. Delete) reachable on
      // phones instead of clipping them offscreen (audit H-24).
      className={cn(
        'fixed left-1/2 z-[45] flex -translate-x-1/2 items-center overflow-x-auto overflow-y-visible bg-secondary text-white shadow-[0_10px_25px_rgba(0,0,0,0.25),0_4px_10px_rgba(0,0,0,0.15)] max-w-[calc(100vw-32px)] [scrollbar-width:thin] [-webkit-overflow-scrolling:touch]',
        isMobile ? 'bottom-[76px] gap-[5px] rounded-2xl px-3.5 py-2.5' : 'bottom-5 gap-1 rounded-2xl px-3 py-2',
      )}
    >
      <span className="rounded-lg bg-primary px-2.5 py-1 text-xs font-bold whitespace-nowrap text-white">{count} selected</span>
      <div className={BAR_DIVIDER} />

      {/* Complete */}
      <button onClick={() => onComplete(currentProjectId)} title="Mark complete" aria-label="Mark complete" className={cn(ACTION_BTN, isMobile ? 'size-[38px]' : 'size-[34px]', ACTION_IDLE)}>
        <CheckCircle2 size={isMobile ? 17 : 15} />
      </button>

      {/* Assign */}
      <div className="relative">
        <button onClick={() => { setShowAssign(o => !o); closeAll(); setShowAssign(true); }} title="Assign" className={cn(ACTION_BTN, isMobile ? 'size-[38px]' : 'size-[34px]', showAssign ? ACTION_ACTIVE : ACTION_IDLE)}>
          <UserPlus size={isMobile ? 17 : 15} />
        </button>
        {showAssign && (
          <>
            <div onClick={closeAll} className="fixed inset-0 z-[49]" />
            <div className={POPOVER_CLASSES}>
              {members.length === 0 ? (
                <div className="px-3 py-2.5 text-xs text-muted-foreground">No members loaded</div>
              ) : members.map(m => (
                <button key={m.id} onClick={() => { onBulkAssign(currentProjectId, m.id); closeAll(); }} className={cn(POP_ITEM, 'text-foreground')}>
                  <div style={m.color ? dataColorStyle(m.color) : undefined} className="size-2 rounded-full bg-(--data-color,#C2410C)" />
                  {m.name}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Priority */}
      <div className="relative">
        <button onClick={() => { closeAll(); setShowPriority(true); }} title="Set priority" className={cn(ACTION_BTN, isMobile ? 'size-[38px]' : 'size-[34px]', showPriority ? ACTION_ACTIVE : ACTION_IDLE)}>
          <Flag size={isMobile ? 17 : 15} />
        </button>
        {showPriority && (
          <>
            <div onClick={closeAll} className="fixed inset-0 z-[49]" />
            <div className={POPOVER_CLASSES}>
              {Object.entries(PRIORITY_META).map(([k, v]) => (
                <button key={k} onClick={() => { onSetPriority(currentProjectId, k); closeAll(); }} className={cn(POP_ITEM, PRIORITY_TEXT_CLASSES[k as keyof typeof PRIORITY_TEXT_CLASSES])}>
                  <Flag size={13} className={PRIORITY_TEXT_CLASSES[k as keyof typeof PRIORITY_TEXT_CLASSES]} />
                  {v.label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* #34: Status */}
      {onBulkSetStatus && (
        <div className="relative">
          <button onClick={() => { closeAll(); setShowStatus(true); }} title="Set status" className={cn(ACTION_BTN, isMobile ? 'size-[38px]' : 'size-[34px]', showStatus ? ACTION_ACTIVE : ACTION_IDLE)}>
            <Play size={isMobile ? 17 : 15} />
          </button>
          {showStatus && (
            <>
              <div onClick={closeAll} className="fixed inset-0 z-[49]" />
              <div className={POPOVER_CLASSES}>
                {STATUS_ORDER.map(s => (
                  <button key={s} onClick={() => { onBulkSetStatus(currentProjectId, s); closeAll(); }} className={cn(POP_ITEM, STATUS_TEXT_CLASSES[s])}>
                    <span className={cn('size-2 rounded-sm', STATUS_DOT_CLASSES[s])} />
                    {STATUS_META[s].label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* #34: Tag */}
      {onBulkAddTag && tags.length > 0 && (
        <div className="relative">
          <button onClick={() => { closeAll(); setShowTag(true); }} title="Add/remove tag" className={cn(ACTION_BTN, isMobile ? 'size-[38px]' : 'size-[34px]', showTag ? ACTION_ACTIVE : ACTION_IDLE)}>
            <TagIcon size={isMobile ? 17 : 15} />
          </button>
          {showTag && (
            <>
              <div onClick={closeAll} className="fixed inset-0 z-[49]" />
              <div className={cn(POPOVER_CLASSES, 'min-w-[220px]')}>
                <div className={POPOVER_CAPTION}>ADD TAG</div>
                {tags.map(tag => (
                  <button key={'a-' + tag.id} onClick={() => { onBulkAddTag(currentProjectId, tag.id); closeAll(); }} className={cn(POP_ITEM, 'text-foreground')}>
                    <span style={dataColorStyle(tag.color)} className="size-2.5 shrink-0 rounded-[3px] bg-(--data-color)" />
                    {tag.name}
                  </button>
                ))}
                <div className="my-1 h-px bg-border" />
                <div className={POPOVER_CAPTION}>REMOVE TAG</div>
                {tags.map(tag => (
                  <button key={'r-' + tag.id} onClick={() => { onBulkRemoveTag?.(currentProjectId, tag.id); closeAll(); }} className={cn(POP_ITEM, 'text-red')}>
                    <span style={dataColorStyle(tag.color)} className="size-2.5 shrink-0 rounded-[3px] bg-(--data-color)" />
                    {tag.name}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* #34: Due date */}
      {onBulkSetDueDate && (
        <div className="relative">
          <button onClick={() => { closeAll(); setShowDueDate(true); }} title="Set due date" className={cn(ACTION_BTN, isMobile ? 'size-[38px]' : 'size-[34px]', showDueDate ? ACTION_ACTIVE : ACTION_IDLE)}>
            <CalendarDays size={isMobile ? 17 : 15} />
          </button>
          {showDueDate && (
            <>
              <div onClick={closeAll} className="fixed inset-0 z-[49]" />
              <div className={POPOVER_CLASSES}>
                <div className="px-2.5 py-1.5">
                  <input
                    autoFocus
                    type="date"
                    onChange={e => { onBulkSetDueDate(currentProjectId, e.target.value || null); closeAll(); }}
                    onKeyDown={e => { if (e.key === 'Escape') closeAll(); }}
                    className="box-border w-full rounded-lg border-[1.5px] border-border px-2 py-1.5 text-[13px] outline-none"
                  />
                </div>
                <button onClick={() => { onBulkSetDueDate(currentProjectId, null); closeAll(); }} className={cn(POP_ITEM, 'mt-0.5 text-muted-foreground')}>
                  <X size={13} /> Clear due date
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* #34: Move to project */}
      {onBulkMoveToProject && otherProjects.length > 0 && (
        <div className="relative">
          <button onClick={() => { closeAll(); setShowProject(true); }} title="Move to project" className={cn(ACTION_BTN, isMobile ? 'size-[38px]' : 'size-[34px]', showProject ? ACTION_ACTIVE : ACTION_IDLE)}>
            <FolderInput size={isMobile ? 17 : 15} />
          </button>
          {showProject && (
            <>
              <div onClick={closeAll} className="fixed inset-0 z-[49]" />
              <div className={POPOVER_CLASSES}>
                {otherProjects.map(p => (
                  <button key={p.id} onClick={() => { onBulkMoveToProject(currentProjectId, p.id); closeAll(); }} className={cn(POP_ITEM, 'text-foreground')}>
                    <span style={dataColorStyle(p.color)} className="size-2.5 shrink-0 rounded-[3px] bg-(--data-color)" />
                    {p.name}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Link / Unlink deps */}
      <button onClick={() => onLink(currentProjectId)} title="Link dependencies" aria-label="Link dependencies" className={cn(ACTION_BTN, isMobile ? 'size-[38px]' : 'size-[34px]', ACTION_IDLE)}>
        <Link2 size={isMobile ? 17 : 15} />
      </button>
      <button onClick={() => onUnlink(currentProjectId)} title="Unlink dependencies" aria-label="Unlink dependencies" className={cn(ACTION_BTN, isMobile ? 'size-[38px]' : 'size-[34px]', ACTION_IDLE)}>
        <Unlink2 size={isMobile ? 17 : 15} />
      </button>

      {/* Bold */}
      <button onClick={() => onBold(currentProjectId)} title="Toggle bold" aria-label="Toggle bold" className={cn(ACTION_BTN, isMobile ? 'size-[38px]' : 'size-[34px]', ACTION_IDLE)}>
        <Bold size={isMobile ? 17 : 15} />
      </button>

      {/* Milestone */}
      <button onClick={() => onMilestone(currentProjectId)} title="Toggle milestone" aria-label="Toggle milestone" className={cn(ACTION_BTN, isMobile ? 'size-[38px]' : 'size-[34px]', ACTION_IDLE)}>
        <Milestone size={isMobile ? 17 : 15} />
      </button>

      {/* #30: Bulk duplicate */}
      {onDuplicateBulk && (
        <button onClick={() => onDuplicateBulk(currentProjectId)} title="Duplicate selected" aria-label="Duplicate selected" className={cn(ACTION_BTN, isMobile ? 'size-[38px]' : 'size-[34px]', ACTION_IDLE)}>
          <Copy size={isMobile ? 17 : 15} />
        </button>
      )}

      {/* Attach files */}
      <input ref={fileRef} type="file" multiple className="hidden" onChange={e => { if (e.target.files?.length) onAttachFiles(currentProjectId, e.target.files); e.target.value = ''; }} />
      <button onClick={() => fileRef.current?.click()} title="Attach files" aria-label="Attach files" className={cn(ACTION_BTN, isMobile ? 'size-[38px]' : 'size-[34px]', ACTION_IDLE)}>
        <FileUp size={isMobile ? 17 : 15} />
      </button>

      <div className={BAR_DIVIDER} />

      {/* Delete */}
      <button onClick={() => setDeleteOpen(true)} title="Delete" aria-label={`Delete ${count} selected tasks`} className={cn(ACTION_BTN, isMobile ? 'size-[38px]' : 'size-[34px]', 'bg-[rgba(255,255,255,0.08)] text-[#FCA5A5]')}>
        <Trash2 size={isMobile ? 17 : 15} />
      </button>

      <ConfirmDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        count={count}
        onConfirm={() => onDelete(currentProjectId)}
      />

      {/* Dismiss */}
      <button onClick={onClearSelection} title="Clear selection" className={cn(ACTION_BTN, isMobile ? 'size-[38px]' : 'size-[34px]', 'bg-[rgba(255,255,255,0.05)] text-ink-faint')}>
        <X size={isMobile ? 17 : 15} />
      </button>
    </div>
  );
}
