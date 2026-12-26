'use client';

import React from 'react';
import { PRIORITY_META, STATUS_META, STATUS_ORDER, type Task, type Tag, type TaskPriority, type TaskStatus, type CreateTaskInput, type MemberInfo, type Section } from '@/features/core/model';
import { Field } from '../ui/Field';
import { TagPill } from '../ui/TagPill';
import { DeviceFilePicker } from '../ui/DeviceFilePicker';
import { FileThumbnail } from '../ui/FileThumbnail';
import { MAX_FILES_PER_UPLOAD, uploadProblem } from '@/shared/files/upload-rules';
import { routes } from '@/shared/navigation/routes';
import Link from 'next/link';
import { X } from 'lucide-react';
import { MarkdownToolbar, applyMarkdownFormat } from '../ui/MarkdownToolbar';
import { selectClasses } from '../ui/styles';
import { TaskWorkspace, TaskWorkspaceSection } from './TaskWorkspace';
import { localDateString, differenceInDateOnlyDays } from '@/shared/utils/date-only';
import type { QuickTaskDraft } from './QuickTaskModal';

export function NewTaskModal({ projectStart, projectName, tasks = [], tags = [], members = [], sections = [], defaultParentId, initial, uploadProvider, onClose, onCreate, onSwitchToQuick }: {
  projectStart: string; projectName?: string; tasks?: Task[]; tags?: Tag[]; members?: MemberInfo[]; sections?: Section[];
  defaultParentId?: string | null;
  /** Answers already given in the quick task form ("More details"). */
  initial?: Partial<QuickTaskDraft>;
  /** When set, offers a way back to the four-question quick form. */
  onSwitchToQuick?: () => void;
  /** Connected storage for attachments: undefined while checking, null when none. */
  uploadProvider?: string | null;
  onClose: () => void;
  /** Files chosen in the form are uploaded by the caller once the task exists. */
  onCreate: (input: CreateTaskInput, attachments: File[]) => void | Promise<string | null>;
}) {
  const [name, setName] = React.useState(initial?.name ?? '');
  const [description, setDescription] = React.useState('');
  const [assignee, setAssignee] = React.useState(initial?.assignee ?? '');
  const [priority, setPriority] = React.useState<TaskPriority>(initial?.priority ?? 'medium');
  const [status, setStatus] = React.useState<TaskStatus>('backlog');
  const [progress, setProgress] = React.useState(0);
  const descriptionRef = React.useRef<HTMLTextAreaElement>(null);
  const [duration, setDuration] = React.useState('5');
  const [start, setStart] = React.useState(localDateString());
  const [dueDate, setDueDate] = React.useState(initial?.dueDate ?? '');
  const [parentId, setParentId] = React.useState(defaultParentId || '');
  const [sectionId, setSectionId] = React.useState('');
  const [recurrence, setRecurrence] = React.useState('');
  const [milestone, setMilestone] = React.useState(false);
  const [selectedTags, setSelectedTags] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);
  // Files wait here until the task is created; uploads need a task id.
  const [attachments, setAttachments] = React.useState<File[]>([]);
  const [attachmentNotice, setAttachmentNotice] = React.useState('');
  const [error, setError] = React.useState('');
  const savingRef = React.useRef(false);
  const invalidDue = !!(start && dueDate && differenceInDateOnlyDays(dueDate, start) < 0);
  const validDuration = duration !== '' && Number.isSafeInteger(Number(duration)) && Number(duration) >= 1;
  const valid = !!name.trim() && !invalidDue && validDuration;
  /** Queue picked files, skipping ones the upload would reject anyway. */
  function addAttachments(picked: File[]) {
    const problems: string[] = [];
    const accepted = picked.filter(file => { const problem = uploadProblem(file); if (problem) problems.push(problem); return !problem; });
    setAttachments(prev => {
      const room = MAX_FILES_PER_UPLOAD - prev.length;
      if (accepted.length > room) problems.push(`You can attach up to ${MAX_FILES_PER_UPLOAD} files here; add more from the task after it's created.`);
      return [...prev, ...accepted.slice(0, Math.max(room, 0))];
    });
    setAttachmentNotice(problems.join(' '));
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || savingRef.current) return;
    savingRef.current = true;
    setSaving(true); setError('');
    try {
      const result = await onCreate({ name: name.trim(), description: description.trim() || undefined, status, progress: status === 'done' ? 100 : progress, priority, assignee, start, dueDate: dueDate || undefined, duration: Number(duration), parentId: parentId || null, sectionId: sectionId || null, recurrence: recurrence || null, milestone, tags: selectedTags }, attachments);
      if (result === null) setError('Task could not be created. Please review the fields and try again.');
    } catch { setError('Task could not be created. Please try again.'); }
    finally { savingRef.current = false; setSaving(false); }
  }
  const field = selectClasses + ' text-foreground';
  const formId = React.useId();
  const draftChanged = !!(attachments.length || name.trim() || description.trim() || selectedTags.length || assignee !== (initial?.assignee ?? '') || priority !== (initial?.priority ?? 'medium') || status !== 'backlog' || progress || dueDate !== (initial?.dueDate ?? '') || recurrence || milestone || sectionId || parentId !== (defaultParentId || '') || start !== localDateString() || duration !== '5');
  const close = () => { if (!savingRef.current && (!draftChanged || window.confirm('Discard this unsaved task?'))) onClose(); };
  const submitButton = <button type="submit" form={formId} disabled={!valid || saving} className="min-h-11 rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{saving ? (attachments.length ? 'Creating and uploading…' : 'Creating…') : 'Create task'}</button>;
  return <TaskWorkspace title="New task" subtitle={projectName || 'Task details'} onClose={close} busy={saving} footer={<>{onSwitchToQuick ? <button type="button" disabled={saving} onClick={onSwitchToQuick} className="mr-auto min-h-11 text-left text-xs font-semibold text-primary disabled:opacity-50">Use the quick form</button> : <p className="mr-auto text-xs text-muted-foreground">Name is required. Changes are saved when you create the task.</p>}<button type="button" disabled={saving} onClick={close} className="min-h-11 rounded-lg border border-border px-4 text-sm font-semibold text-foreground disabled:opacity-50">Cancel</button>{submitButton}</>}>
    <form id={formId} onSubmit={submit} className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-5">
        <TaskWorkspaceSection title="Task details">
          <Field label="Task name"><input autoFocus required maxLength={200} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Draft launch email" className={field + ' font-semibold'}/></Field>
          <Field label="Description"><MarkdownToolbar onFormat={format=>applyMarkdownFormat(format,descriptionRef.current,description,setDescription)}/><textarea ref={descriptionRef} maxLength={5000} rows={7} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Describe the task, context and expected outcome…" className={field + ' min-h-36 resize-y'}/></Field>
          <Field label="Tags"><div className="flex flex-wrap gap-2">{tags.length ? tags.map(tag=><button type="button" key={tag.id} aria-pressed={selectedTags.includes(tag.id)} onClick={()=>setSelectedTags(prev=>prev.includes(tag.id)?prev.filter(id=>id!==tag.id):[...prev,tag.id])} className={'rounded-full border p-0.5 ' + (selectedTags.includes(tag.id)?'border-primary ring-1 ring-primary':'border-transparent')}><TagPill tag={tag}/>{selectedTags.includes(tag.id) && <span className="px-1 text-xs text-primary">✓</span>}</button>) : <p className="text-sm text-muted-foreground">No project tags available.</p>}</div></Field>
        </TaskWorkspaceSection>
        <TaskWorkspaceSection title="Attachments">
          {uploadProvider === null ? (
            <p className="text-sm text-muted-foreground">
              <Link href={routes.settings()} className="font-semibold text-primary">Connect Google Drive</Link> to attach files. Files are saved in your own drive.
            </p>
          ) : (
            <>
              <DeviceFilePicker disabled={uploadProvider === undefined || saving} onSelect={addAttachments}/>
              {attachmentNotice && <p role="status" className="text-xs text-red">{attachmentNotice}</p>}
              {attachments.length > 0 && <ul className="flex flex-col gap-1.5" aria-label="Files to upload">{attachments.map((file, index)=><li key={file.name + index} className="flex min-w-0 items-center gap-2 rounded-btn border border-border bg-gray-wash px-2.5 py-1.5"><FileThumbnail name={file.name} size="sm"/><span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground" title={file.name}>{file.name}</span><button type="button" disabled={saving} onClick={()=>setAttachments(prev=>prev.filter((_, i)=>i!==index))} aria-label={`Don't upload ${file.name}`} className="flex min-h-8 min-w-8 items-center justify-center text-muted-foreground disabled:opacity-50"><X size={14}/></button></li>)}</ul>}
              <p className="text-xs text-muted-foreground">Files upload to your Google Drive when you create the task.</p>
            </>
          )}
        </TaskWorkspaceSection>
        <TaskWorkspaceSection title="Collaboration">
          <p className="text-sm leading-relaxed text-muted-foreground">After creating this task, open it to add subtasks, dependencies, comments, followers and time logs. These features require a saved task.</p>
        </TaskWorkspaceSection>
      </div>
      <div className="flex min-w-0 flex-col gap-5">
        <TaskWorkspaceSection title="Properties">
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Field label="Status"><select value={status} onChange={e=>{const value=e.target.value as TaskStatus;setStatus(value);setProgress(prev=>value==='done'?100:prev===100?0:prev);}} className={field}>{STATUS_ORDER.map(s=><option key={s} value={s}>{STATUS_META[s].label}</option>)}</select></Field>
            <Field label="Priority"><select value={priority} onChange={e=>setPriority(e.target.value as TaskPriority)} className={field}>{Object.entries(PRIORITY_META).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}</select></Field>
            <Field label="Assignee"><select value={assignee} onChange={e=>setAssignee(e.target.value)} className={field}><option value="">Unassigned</option>{members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
            <Field label="Parent task"><select value={parentId} onChange={e=>setParentId(e.target.value)} className={field}><option value="">None (top-level task)</option>{tasks.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
            {sections.length>0 && <Field label="Section"><select value={sectionId} onChange={e=>setSectionId(e.target.value)} className={field}><option value="">No section</option>{sections.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>}
            <Field label="Recurrence"><select value={recurrence} onChange={e=>setRecurrence(e.target.value)} className={field}><option value="">None</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></Field>
          </div>
          <Field label={'Progress — '+progress+'%'}><input type="range" min={0} max={100} step={5} value={progress} onChange={e=>{const val=Number(e.target.value);setProgress(val);if(val===100)setStatus('done');else if(status==='done')setStatus('in_progress');}} className="w-full accent-primary"/></Field>
          <label className="flex items-center gap-2 text-sm font-medium text-foreground"><input type="checkbox" checked={milestone} onChange={e=>setMilestone(e.target.checked)} className="size-4 accent-primary"/> Mark as milestone</label>
        </TaskWorkspaceSection>
        <TaskWorkspaceSection title="Schedule">
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Field label="Start date"><input type="date" value={start} onChange={e=>setStart(e.target.value)} className={field}/></Field>
            <Field label="Due date"><input type="date" min={start || undefined} value={dueDate} onChange={e=>setDueDate(e.target.value)} className={field}/></Field>
            <Field label="Duration (days)"><input type="number" min={1} step={1} required value={duration} onChange={e=>setDuration(e.target.value)} className={field}/></Field>
          </div>
          {projectStart && <p className="text-xs text-muted-foreground">Project start: {projectStart.slice(0,10)}</p>}
          {invalidDue && <p role="alert" className="text-sm text-red">Due date must be on or after the start date.</p>}
          {!validDuration && <p role="alert" className="text-sm text-red">Duration must be a whole number of at least one day.</p>}
        </TaskWorkspaceSection>
        {error && <p role="alert" className="rounded-lg border border-red bg-red-soft p-3 text-sm text-red-deep">{error}</p>}
      </div>
    </form>
  </TaskWorkspace>;
}
