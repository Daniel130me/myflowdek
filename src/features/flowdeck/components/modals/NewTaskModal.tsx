'use client';

import React from 'react';
import { X } from 'lucide-react';
import { PRIORITY_META, TODAY, TAG_COLORS, type Task, type Tag, type TaskPriority, type CreateTaskInput, type MemberInfo } from '@/features/flowdeck/model';
import { useViewport } from '../../hooks/useViewport';
import { Field } from '../ui/Field';
import { Modal } from '../ui/Modal';
import { selectClasses } from '../ui/styles';
import { cn } from '@/lib/utils';
import { differenceInDateOnlyDays, localDateString } from '@/shared/utils/date-only';

export function NewTaskModal({ projectStart, tasks = [], tags = [], members = [], defaultParentId, onClose, onCreate }: { projectStart: string; tasks?: Task[]; tags?: Tag[]; members?: MemberInfo[]; /** Pre-selected parent (from /tasks/new?parent=<id>, e.g. "Add subtask"). */ defaultParentId?: string | null; onClose: () => void; onCreate: (input: CreateTaskInput) => void }) {
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [assignee, setAssignee] = React.useState(members[0]?.id ?? '');
  const [priority, setPriority] = React.useState<TaskPriority>('medium');
  const [duration, setDuration] = React.useState(5);
  const [start, setStart] = React.useState(localDateString(TODAY));
  const [dueDate, setDueDate] = React.useState('');
  // Pre-fill from the route so "Add subtask" lands with the right parent
  // selected instead of silently creating an unrelated top-level task.
  const [parentId, setParentId] = React.useState<string | null>(defaultParentId ?? null);
  const [selectedTags, setSelectedTags] = React.useState<Set<string>>(new Set());

  function submit() {
    if (!name.trim()) return;
    // Reject a due date before the start date — the server accepts it, but
    // the timeline math and overdue indicators then behave nonsensically
    // (audit Table 7.1, new task modal validation gaps).
    if (dueDate && differenceInDateOnlyDays(dueDate, start) < 0) return;
    onCreate({
      name: name.trim(),
      description: description.trim() || undefined,
      status: 'backlog',
      assignee,
      start,
      // A cleared number input must never send 0 or NaN as a duration.
      duration: Math.max(1, Math.floor(Number(duration)) || 1),
      priority,
      dueDate: dueDate || undefined,
      tags: [...selectedTags],
      parentId: parentId || null,
    });
  }

  const invalidDue = !!dueDate && differenceInDateOnlyDays(dueDate, start) < 0;

  const { isMobile } = useViewport();

  const descClasses = 'w-full rounded-btn border-[1.5px] border-border bg-card px-3.5 py-2.5 text-[13.5px] leading-snug text-foreground outline-none min-h-20 resize-y';

  /* Build parent task options */
  const topLevelTasks = tasks.filter(t => !t.parentId);
  const parentOptions: { id: string; name: string; indent: number }[] = [];
  for (const top of topLevelTasks) {
    parentOptions.push({ id: top.id, name: top.name, indent: 0 });
    const children = tasks.filter(t => t.parentId === top.id);
    for (const child of children) { parentOptions.push({ id: child.id, name: child.name, indent: 1 }); }
  }

  const parentSelectContent = (
    <Field label="Parent task">
      <select value={parentId || ''} onChange={e => setParentId(e.target.value || null)} className={selectClasses}>
        <option value="">None (top-level task)</option>
        {parentOptions.map(opt => (
          <option key={opt.id} value={opt.id}>{opt.indent > 0 ? '\u2014 ' : ''}{opt.name}</option>
        ))}
      </select>
    </Field>
  );

  const tagToggle = (tagId: string) => {
    setSelectedTags(prev => { const n = new Set(prev); if (n.has(tagId)) n.delete(tagId); else n.add(tagId); return n; });
  };

  const tagPickerContent = tags.length > 0 ? (
    <Field label="Tags">
      <div className="flex flex-wrap gap-1.5">
        {tags.map(tag => (
          <button key={tag.id} onClick={() => tagToggle(tag.id)}
            className={cn(
              'cursor-pointer rounded-full border-[1.5px] px-3 py-1 text-xs font-semibold transition-colors duration-150',
              selectedTags.has(tag.id)
                ? 'border-(--tag-border) bg-(--tag-bg) text-(--tag-fg)'
                : 'border-border bg-card text-(--tag-fg)',
            )}
            /* Data-driven tag colors (stored tag.color + TAG_COLORS lookup)
               — CSS-variable bridge, same pattern as palette.tagPaletteStyle. */
            style={selectedTags.has(tag.id)
              ? { '--tag-fg': tag.color, '--tag-border': tag.color, '--tag-bg': TAG_COLORS.find(c => c.text === tag.color)?.bg || '#F3F4F6' } as React.CSSProperties
              : { '--tag-fg': tag.color } as React.CSSProperties}
          >{tag.name}</button>
        ))}
      </div>
    </Field>
  ) : null;

  if (isMobile) {
    return (
      <Modal open onClose={onClose} label="New task" variant="bottom-sheet" zIndex={50}>
        <form onSubmit={e => { e.preventDefault(); submit(); }}>
        <div className="mx-auto mt-1 mb-4 h-1 w-9 rounded-[2px] bg-border" />
        <h3 className="m-0 mb-[18px] text-lg">New task</h3>
          <Field label="Task name"><input autoFocus maxLength={200} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Draft launch email" className={selectClasses} /></Field>
          <Field label="Description"><textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Add a more detailed description\u2026" className={descClasses} /></Field>
          {parentSelectContent}
          {tagPickerContent}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Assignee"><select value={assignee} onChange={e => setAssignee(e.target.value)} className={selectClasses}>{members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
            <Field label="Priority"><select value={priority} onChange={e => setPriority(e.target.value as TaskPriority)} className={selectClasses}>{Object.entries(PRIORITY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
            <Field label="Start date"><input type="date" value={start} onChange={e => setStart(e.target.value)} className={selectClasses} /></Field>
            <Field label="Due date"><input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} className={selectClasses} /></Field>
            <Field label="Duration (days)"><input type="number" min={1} value={duration} onChange={e => setDuration(Math.max(1, Math.floor(Number(e.target.value)) || 1))} className={selectClasses} /></Field>
          </div>
          {invalidDue && <div className="-mt-1 text-xs text-red">Due date must be on or after the start date.</div>}
          <div className="mt-3 flex gap-2.5">
            <button type="button" onClick={onClose} className="flex-1 cursor-pointer rounded-xl border-0 bg-line-soft py-3.5 text-[15px] font-bold text-foreground">Cancel</button>
            <button type="submit" disabled={!name.trim() || invalidDue} className={cn('flex-[2] rounded-xl border-0 py-3.5 text-[15px] font-bold text-white', name.trim() && !invalidDue ? 'cursor-pointer bg-primary shadow-[0_1px_3px_rgba(254,128,41,0.2)]' : 'cursor-not-allowed bg-border')}>Create task</button>
          </div>
        </form>
      </Modal>
    );
  }

  return (
    <Modal open onClose={onClose} label="New task" variant="center" zIndex={60} className="p-6">
      <form onSubmit={e => { e.preventDefault(); submit(); }}>
      <div className="mb-4 flex justify-between">
        <h3 className="m-0 text-[17px]">New task</h3>
        <button type="button" onClick={onClose} aria-label="Close" className="cursor-pointer border-0 bg-transparent"><X size={18} /></button>
      </div>
        <Field label="Task name"><input autoFocus maxLength={200} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Draft launch email" className={selectClasses} /></Field>
        <Field label="Description"><textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Add a more detailed description\u2026" className={descClasses} /></Field>
        {parentSelectContent}
        {tagPickerContent}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Assignee"><select value={assignee} onChange={e => setAssignee(e.target.value)} className={selectClasses}>{members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
          <Field label="Priority"><select value={priority} onChange={e => setPriority(e.target.value as TaskPriority)} className={selectClasses}>{Object.entries(PRIORITY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
          <Field label="Start date"><input type="date" value={start} onChange={e => setStart(e.target.value)} className={selectClasses} /></Field>
          <Field label="Due date"><input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} className={selectClasses} /></Field>
          <Field label="Duration (days)"><input type="number" min={1} value={duration} onChange={e => setDuration(Math.max(1, Math.floor(Number(e.target.value)) || 1))} className={selectClasses} /></Field>
        </div>
        {invalidDue && <div className="-mt-1 text-xs text-red">Due date must be on or after the start date.</div>}
        <div className="mt-3 flex gap-2.5">
          <button type="button" onClick={onClose} className="flex-1 cursor-pointer rounded-btn border-0 bg-line-soft py-2.5 text-[13.5px] font-bold text-foreground">Cancel</button>
          <button type="submit" disabled={!name.trim() || invalidDue} className={cn('flex-[2] rounded-btn border-0 py-2.5 text-[13.5px] font-bold text-white', name.trim() && !invalidDue ? 'cursor-pointer bg-primary shadow-[0_1px_3px_rgba(254,128,41,0.2)]' : 'cursor-not-allowed bg-border')}>Create task</button>
        </div>
      </form>
    </Modal>
  );
}
