'use client';

import React from 'react';
import {
  UserPlus, Repeat, Link2, Unlink2, Trash2, Bold, Palette, Diamond,
  Indent, Outdent, Hash, Scissors, Copy, ClipboardPaste, Paperclip,
  FileUp, FileDown, Printer, Share2, ArrowLeft, X, Columns3,
} from 'lucide-react';
import { COLOR_SWATCHES, type MemberInfo } from '@/features/flowdeck/model';
import { dataColorStyle } from '@/features/flowdeck/model/palette';
import { Modal } from '../ui/Modal';
import { ConfirmDeleteDialog } from '../ui/ConfirmDeleteDialog';
import { ColumnManager } from './ColumnManager';
import { Avatar } from '../ui/Avatar';
import { cn } from '@/lib/utils';
import type { GridActions } from './types';

export function MobileToolbarSheet({ projectId, grid, hasSelection, onClose, members = [] }: {
  projectId: string; grid: GridActions; hasSelection: boolean; onClose: () => void; members?: MemberInfo[];
}) {
  
  const [colorPicker, setColorPicker] = React.useState(false);
  const [assignPicker, setAssignPicker] = React.useState(false);
  const [recurrencePicker, setRecurrencePicker] = React.useState(false);
  const [columnsOpen, setColumnsOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [triggerImport, setTriggerImport] = React.useState(0);
  const [triggerAttach, setTriggerAttach] = React.useState(0);
  const localImportRef = React.useRef<HTMLInputElement>(null);
  const localAttachRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (triggerImport > 0) localImportRef.current?.click();
  }, [triggerImport]);
  React.useEffect(() => {
    if (triggerAttach > 0) localAttachRef.current?.click();
  }, [triggerAttach]);

  const sectionTitle = (text: string) => (
    <div className="mt-1 pt-3 pb-1.5 text-[11px] font-bold uppercase tracking-[0.8px] text-muted-foreground">{text}</div>
  );

  const actionRow = (Icon: React.ElementType, label: string, onClick: () => void, disabled = false, color?: string) => (
    <button
      key={label}
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      className={cn(
        'flex min-h-12 w-full items-center gap-3.5 rounded-xl border border-border bg-card px-3.5 py-3 text-left text-sm font-medium',
        disabled ? 'cursor-not-allowed text-muted-foreground' : color ? 'cursor-pointer text-red-deep' : 'cursor-pointer text-foreground hover:bg-muted',
      )}
      
    >
      <Icon size={20} strokeWidth={2} className="shrink-0" />
      {label}
    </button>
  );

  return (
    <>
    <Modal open={!deleteOpen} onClose={onClose} label="Task toolbar" variant="bottom-sheet" zIndex={60} className="max-h-[85dvh] px-3 pt-2 pb-[calc(16px+env(safe-area-inset-bottom,0px))] text-card-foreground">
      <div className="sticky top-0 z-10 mb-2 flex items-center justify-between bg-card px-1 py-2"><h2 className="text-base font-bold">Task tools</h2><button type="button" aria-label="Close task tools" onClick={onClose} className="flex size-11 items-center justify-center rounded-lg text-foreground"><X size={20}/></button></div>
      <input ref={localImportRef} type="file" accept=".csv" className="hidden" onChange={e => { if (e.target.files?.[0]) grid.onImportCSV(projectId, e.target.files[0]); e.target.value = ''; }} />
      <input ref={localAttachRef} type="file" multiple className="hidden" onChange={e => { if (e.target.files?.length) grid.onAttachFiles(projectId, e.target.files); e.target.value = ''; }} />
      <div className="flex flex-col gap-2">
        <div className="mx-auto mt-1 mb-2 h-1 w-9 rounded-[2px] bg-border" />

        {!assignPicker && !colorPicker && !recurrencePicker && !columnsOpen && (
          <>
            {sectionTitle('SELECTION')}
            {!hasSelection && <p className="mb-2 px-2 text-xs text-muted-foreground">Select a task to enable task actions.</p>}
            {actionRow(UserPlus, 'Assign to\u2026', () => setAssignPicker(true), !hasSelection)}
            {actionRow(Repeat, 'Set recurrence', () => setRecurrencePicker(true), !hasSelection)}
            {actionRow(Link2, 'Link tasks', () => grid.onLink(projectId), grid.selectedIds.size < 2)}
            {actionRow(Unlink2, 'Unlink tasks', () => grid.onUnlink(projectId), !hasSelection)}
            {actionRow(Trash2, 'Delete selected', () => setDeleteOpen(true), !hasSelection, 'var(--red)')}

            {sectionTitle('FORMATTING')}
            {actionRow(Columns3, 'Manage custom columns', () => setColumnsOpen(true))}
            {actionRow(Bold, 'Toggle bold', () => grid.onToggleBold(projectId), !hasSelection)}
            {actionRow(Palette, 'Colour tag', () => setColorPicker(true), !hasSelection)}
            {actionRow(Diamond, 'Toggle milestone', () => grid.onToggleMilestone(projectId), !hasSelection)}
            {actionRow(Indent, 'Indent', () => grid.onIndent(projectId), !hasSelection)}
            {actionRow(Outdent, 'Outdent', () => grid.onOutdent(projectId), !hasSelection)}
            {actionRow(Hash, `Duration: ${grid.durationUnit}`, grid.onToggleDurationUnit)}

            {sectionTitle('CLIPBOARD & FILES')}
            {actionRow(Scissors, 'Cut', () => grid.onCut(projectId), !hasSelection)}
            {actionRow(Copy, 'Copy', () => grid.onCopy(projectId), !hasSelection)}
            {actionRow(ClipboardPaste, 'Paste', () => grid.onPaste(projectId), !grid.canPaste)}
            {actionRow(Paperclip, 'Attach files', () => setTriggerAttach(n => n + 1), !hasSelection)}

            {sectionTitle('IMPORT / EXPORT')}
            {actionRow(FileUp, 'Import CSV', () => setTriggerImport(n => n + 1))}
            {actionRow(FileDown, 'Export CSV', () => { grid.onExportCSV(projectId); onClose(); })}
            {actionRow(Printer, 'Print', grid.onPrint)}
            {actionRow(Share2, 'Share project', () => { grid.onOpenShare(projectId); onClose(); })}
          </>
        )}

        {recurrencePicker && <><button type="button" onClick={()=>setRecurrencePicker(false)} className="flex min-h-11 items-center gap-2 font-semibold text-foreground"><ArrowLeft size={18}/> Back</button>{[['none','No recurrence'],['daily','Daily'],['weekly','Weekly'],['monthly','Monthly']].map(([key,label])=>actionRow(Repeat,label,()=>{grid.onSetRecurrence(projectId,key==='none'?null:key);onClose();}))}</>}
        {columnsOpen && <><button type="button" onClick={()=>setColumnsOpen(false)} className="flex min-h-11 items-center gap-2 font-semibold text-foreground"><ArrowLeft size={18}/> Back</button><ColumnManager projectId={projectId} customCols={grid.customCols} onAddColumn={grid.onAddColumn} onRemoveColumn={grid.onRemoveColumn}/></>}
        {assignPicker && (
          <>
            <button onClick={() => setAssignPicker(false)} className="flex min-h-11 cursor-pointer items-center gap-1.5 border-0 bg-transparent py-2 text-sm font-semibold text-muted-foreground"><ArrowLeft size={16} /> Assign to</button>
            {members.map(m => (
              <button key={m.id} onClick={() => { grid.onBulkAssign(projectId, m.id); onClose(); }} className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl border-0 bg-transparent px-3.5 py-3 text-left text-sm text-foreground">
                <Avatar id={m.id} size={22} /> {m.name}
              </button>
            ))}
          </>
        )}

        {colorPicker && (
          <>
            <button onClick={() => setColorPicker(false)} className="flex min-h-11 cursor-pointer items-center gap-1.5 border-0 bg-transparent py-2 text-sm font-semibold text-muted-foreground"><ArrowLeft size={16} /> Colour tag</button>
            <div className="flex flex-wrap gap-2.5 px-1 py-3">
              {COLOR_SWATCHES.map((c, i) => (
                <button
                  key={i} onClick={() => { grid.onSetColor(projectId, c); onClose(); }}
                  title={c || 'No colour'}
                  className={cn('h-9 w-9 cursor-pointer rounded-xl', c ? 'bg-(--data-color)' : 'border border-dashed border-muted-foreground bg-card')}
                  style={c ? dataColorStyle(c) : undefined}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </Modal>
    <ConfirmDeleteDialog open={deleteOpen} onOpenChange={setDeleteOpen} count={grid.selectedIds.size} onConfirm={()=>{grid.onDeleteSelected(projectId);onClose();}}/>
    </>
  );
}
