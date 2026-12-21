'use client';

import React from 'react';
import {
  Plus, MoreHorizontal, UserPlus, Repeat, Outdent, Indent,
  Link2, Unlink2, Trash2, Bold, Palette, Hash, Diamond, FileUp, FileDown,
  Printer, Scissors, Copy, ClipboardPaste, Paperclip, Columns3, Share2,
} from 'lucide-react';
import { COLOR_SWATCHES, type Task, type MemberInfo } from '@/features/core/model';
import { dataColorStyle } from '@/features/core/model/palette';
import { ConfirmDeleteDialog } from '@/features/core/components/ui/ConfirmDeleteDialog';
import { useViewport } from '../../hooks/useViewport';
import { Avatar } from '../ui/Avatar';
import { popoverRowClasses } from '../ui/styles';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ColumnManager } from './ColumnManager';
import type { GridActions } from './types';
import { MobileToolbarSheet } from './MobileToolbarSheet';

export function GridToolbar({ projectId, tasks, grid, filterSlot, extraLeft, members = [] }: { projectId: string; tasks: Task[]; grid: GridActions; filterSlot?: React.ReactNode; extraLeft?: React.ReactNode; members?: MemberInfo[] }) {
  const { isMobile } = useViewport();
  const [open, setOpen] = React.useState<string | null>(null);
  const [mobileSheet, setMobileSheet] = React.useState(false);
  const importRef = React.useRef<HTMLInputElement>(null);
  const attachRef = React.useRef<HTMLInputElement>(null);
  const hasSelection = grid.selectedIds.size > 0;
  // Delete selected is confirmed — typed for bulk (audit H-03).
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const toggle = (key: string) => setOpen(o => o === key ? null : key);

  /* ---- Mobile: compact toolbar + bottom sheet ---- */
  if (isMobile) {
    return (
      <>
        <div className="mb-2.5 flex items-center gap-1.5">
          <button
            onClick={e => { e.stopPropagation(); grid.onAddTask(projectId); }}
            className="flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-btn border-0 bg-primary px-3.5 py-2 text-[13px] font-semibold text-primary-foreground shadow-[0_1px_3px_rgba(254,128,41,0.2)]"
          >
            <Plus size={16} /> Add
          </button>
          <div className="flex-1" />
          {hasSelection && <span className="mr-1 text-xs text-muted-foreground">{grid.selectedIds.size} selected</span>}
          <button onClick={() => setMobileSheet(true)} aria-label="More task actions" className="flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-btn border border-border bg-card px-3 text-sm font-semibold text-foreground"><MoreHorizontal size={18} /> Tools</button>
        </div>
        {mobileSheet && <MobileToolbarSheet projectId={projectId} grid={grid} hasSelection={hasSelection} onClose={() => setMobileSheet(false)} members={members} />}
      </>
    );
  }

  /* ---- Desktop toolbar ---- */
  const buttonClasses = (key: string, disabled?: boolean) => cn(
    'flex h-[30px] w-[30px] items-center justify-center rounded-btn border',
    open === key
      ? 'cursor-pointer border-foreground bg-foreground text-background'
      : disabled
        ? 'cursor-not-allowed border-border bg-line-soft text-muted-foreground'
        : 'cursor-pointer border-border bg-line-soft text-foreground',
  );

  /**
   * One toolbar button. With `popover` it opens a Radix popover that keeps
   * itself inside the viewport (the old absolutely positioned panel ran off
   * the right edge and made the page scroll sideways). Otherwise it runs
   * `onClick`.
   */
  const iconBtn = (Icon: React.ElementType, key: string, title: string, opts: { disabled?: boolean; onClick?: () => void; popover?: React.ReactNode } = {}) => {
    if (opts.popover) {
      return (
        <Popover key={key} open={open === key} onOpenChange={next => setOpen(next ? key : null)}>
          <PopoverTrigger asChild>
            <button type="button" disabled={opts.disabled} title={title} aria-label={title} className={cn('shrink-0', buttonClasses(key, opts.disabled))}>
              <Icon size={15} />
            </button>
          </PopoverTrigger>
          <PopoverContent className="min-w-[190px]">{opts.popover}</PopoverContent>
        </Popover>
      );
    }
    return (
      <button key={key} type="button" onClick={opts.onClick} disabled={opts.disabled} title={title} aria-label={title} className={cn('shrink-0', buttonClasses(key, opts.disabled))}>
        <Icon size={15} />
      </button>
    );
  };

  const Sep = () => <div aria-hidden className="mx-[3px] h-[22px] w-px shrink-0 bg-border" />;

  return (
    <div className="mb-2.5 flex flex-wrap items-center gap-1.5 rounded-btn border border-border bg-card p-2">
      {extraLeft}

      <button
        type="button"
        onClick={() => grid.onAddTask(projectId)}
        className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-btn border-0 bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-[0_1px_3px_rgba(254,128,41,0.2)]"
      >
        <Plus size={14} /> Add task
      </button>

      {iconBtn(UserPlus, 'assign', 'Assign to\u2026', {
        disabled: !hasSelection,
        popover: (
          <div>{members.map(m => (
            <button key={m.id} onClick={() => { grid.onBulkAssign(projectId, m.id); setOpen(null); }} className={popoverRowClasses}>
              <Avatar id={m.id} size={18} /> {m.name}
            </button>
          ))}</div>
        )
      })}

      {iconBtn(Repeat, 'recur', 'Set recurrence', {
        disabled: !hasSelection,
        popover: (
          <div>{[['none', 'No recurrence'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']].map(([k, label]) => (
            <button key={k} onClick={() => { grid.onSetRecurrence(projectId, k === 'none' ? null : k); setOpen(null); }} className={popoverRowClasses}>{label}</button>
          ))}</div>
        )
      })}

      <Sep />
      {iconBtn(Outdent, 'outdent', 'Outdent', { onClick: () => grid.onOutdent(projectId), disabled: !hasSelection })}
      {iconBtn(Indent, 'indent', 'Indent', { onClick: () => grid.onIndent(projectId), disabled: !hasSelection })}

      <Sep />
      {iconBtn(Link2, 'link', 'Link selected tasks', { onClick: () => grid.onLink(projectId), disabled: grid.selectedIds.size < 2 })}
      {iconBtn(Unlink2, 'unlink', 'Unlink selected tasks', { onClick: () => grid.onUnlink(projectId), disabled: !hasSelection })}
      {iconBtn(Trash2, 'delete', 'Delete selected', { onClick: () => setDeleteOpen(true), disabled: !hasSelection })}

      <Sep />
      {iconBtn(Bold, 'bold', 'Bold text', { onClick: () => grid.onToggleBold(projectId), disabled: !hasSelection })}
      {iconBtn(Palette, 'color', 'Colour tag', {
        disabled: !hasSelection,
        popover: (
          <div className="flex w-[140px] flex-wrap gap-1.5">
            {COLOR_SWATCHES.map((c, i) => (
              <button
                key={i} onClick={() => { grid.onSetColor(projectId, c); setOpen(null); }}
                title={c || 'No colour'}
                className={cn('h-[22px] w-[22px] cursor-pointer rounded-btn', c ? 'bg-(--data-color)' : 'border border-dashed border-muted-foreground bg-white')}
                style={c ? dataColorStyle(c) : undefined}
              />
            ))}
          </div>
        )
      })}
      {iconBtn(Hash, 'numfmt', `Duration: ${grid.durationUnit}`, { onClick: grid.onToggleDurationUnit })}
      {iconBtn(Diamond, 'milestone', 'Mark as milestone', { onClick: () => grid.onToggleMilestone(projectId), disabled: !hasSelection })}

      <Sep />
      <input ref={importRef} type="file" accept=".csv" className="hidden" onChange={e => { if (e.target.files?.[0]) grid.onImportCSV(projectId, e.target.files[0]); e.target.value = ''; }} />
      {iconBtn(FileUp, 'import', 'Import CSV', { onClick: () => importRef.current?.click() })}
      {iconBtn(FileDown, 'export', 'Export CSV', { onClick: () => grid.onExportCSV(projectId) })}
      {iconBtn(Printer, 'print', 'Print', { onClick: grid.onPrint })}

      <Sep />
      {iconBtn(Scissors, 'cut', 'Cut', { onClick: () => grid.onCut(projectId), disabled: !hasSelection })}
      {iconBtn(Copy, 'copy', 'Copy', { onClick: () => grid.onCopy(projectId), disabled: !hasSelection })}
      {iconBtn(ClipboardPaste, 'paste', 'Paste', { onClick: () => grid.onPaste(projectId), disabled: !grid.canPaste })}

      <Sep />
      <input ref={attachRef} type="file" multiple className="hidden" onChange={e => { if (e.target.files?.length) grid.onAttachFiles(projectId, e.target.files); e.target.value = ''; }} />
      {iconBtn(Paperclip, 'attach', 'Attach files to selected task', { onClick: () => attachRef.current?.click(), disabled: !hasSelection })}

      {iconBtn(Columns3, 'column', 'Add or remove columns', {
        popover: <ColumnManager projectId={projectId} customCols={grid.customCols} onAddColumn={grid.onAddColumn} onRemoveColumn={grid.onRemoveColumn} />
      })}

      {filterSlot}

      {iconBtn(Share2, 'share', 'Share project', { onClick: () => grid.onOpenShare(projectId) })}

      <span className="ml-auto shrink-0 whitespace-nowrap text-[11.5px] text-muted-foreground">
        {hasSelection ? `${grid.selectedIds.size} selected` : 'Select rows to enable row actions'}
      </span>

      <ConfirmDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        count={grid.selectedIds.size}
        onConfirm={() => grid.onDeleteSelected(projectId)}
      />
    </div>
  );
}
