'use client';

import React, { useState, useRef, useEffect } from 'react';
import { X, ArrowLeft, Calendar, Link2, Diamond, Repeat, Tag as TagIcon, Plus, Trash2, Eye, ExternalLink, Copy, FolderInput, ArrowUpCircle, ArrowDownCircle } from 'lucide-react';
import { toast } from 'sonner';
import { STATUS_META, PRIORITY_META, fmtRange, getDueDateStatus, dueDateOffsetLabel, type Task, type FileItem, type Tag, type Comment, type ActivityEntry, type TimeLog, type CustomColumn, type TaskStatus, type TaskPriority, type MemberInfo } from '@/features/core/model';
import { DUE_CHIP_CLASSES, dataColorStyle } from '@/features/core/model/palette';
import { StatusPill } from '../ui/StatusPill';
import { FileThumbnail } from '../ui/FileThumbnail';
import { Field } from '../ui/Field';
import { TaskWorkspace, TaskWorkspaceSection } from './TaskWorkspace';
import { SubtasksSection } from '../ui/SubtasksSection';
import { TagPill, CommentsSection, FollowersSection, TimeTrackingSection, DuplicateTaskDialog, MarkdownDescription, DeviceFilePicker } from '../ui';
import { selectClasses } from '../ui/styles';
import { toDateInputValue, differenceInDateOnlyDays } from '@/shared/utils/date-only';
import { CloudFilePickerModal } from './CloudFilePickerModal';
import { TaskTalentPanel } from '@/features/talent/TaskTalentPanel';
import { PlatformDropdown } from '@/components/ui/platform-dropdown';
import { cn } from '@/lib/utils';

interface TaskDetailPanelProps {
  task: Task;
  projectName?: string;
  allTasks: Task[];
  files?: FileItem[];
  tags?: Tag[];
  comments?: Comment[];
  activity?: ActivityEntry[];
  parentTask?: Task | null;
  onClose: () => void;
  onUpdate: (patch: Partial<Task>) => void;
  onAddSubtask?: (parentId: string) => void;
  onNavigateToTask?: (id: string) => void;
  onToggleTaskTag?: (taskId: string, tagId: string) => void;
  onAddTag?: (tag: Tag) => void;
  onRemoveTag?: (tagId: string) => void;
  onAddComment?: (taskId: string, text: string, parentId?: string | null, fileIds?: string[], mentionedUserIds?: string[]) => void;
  onDeleteComment?: (commentId: string) => void;
  onEditComment?: (commentId: string, newText: string) => void;
  onToggleReaction?: (commentId: string, emoji: string) => void;
  onToggleFollower?: (taskId: string, userId: string) => void;
  timeLogs?: TimeLog[];
  onAddTimeLog?: (taskId: string, minutes: number, note: string) => void;
  onDeleteTimeLog?: (timeLogId: string) => void;
  currentUserId: string;
  customCols?: CustomColumn[];
  onViewFile?: (fileId: string) => void;
  onRemoveFile?: (fileId: string) => void;
  onLinkFile?: (fileId: string, taskId: string, linked?: boolean) => void;
  /** Upload files from the device to this task (resolves when done). */
  /** Upload device files to this task; may resolve with the uploaded file ids. */
  onAddFiles?: (files: File[]) => void | Promise<void | string[]>;
  onFileAttached?: () => void;
  /* #30: Duplicate with options */
  onDuplicateTaskWithOptions?: (id: string, opts: { includeSubtasks: boolean; includeComments: boolean; includeAttachments: boolean }) => void;
  /* #32: Move to project */
  onMoveToProject?: (taskId: string, targetProjectId: string) => void;
  projects?: Record<string, { id: string; name: string; color: string; start: string; end: string }>;
  currentProjectId?: string | null;
  /* #33: Promote / Demote */
  onPromoteSubtask?: (taskId: string) => void;
  onDemoteToSubtask?: (taskId: string, newParentId: string) => void;
  /* #35: Section assignment */
  onSetTaskSection?: (taskId: string, sectionId: string | null) => void;
  sections?: { id: string; name: string }[];
  /** Real project members for the assignee <select>. Sourced from
   *  `useProjectMembers` by the parent. When omitted the select shows an
   *  empty option so the field still renders. */
  members?: MemberInfo[];
}

/* Description field is now in MarkdownDescription.tsx — supports Markdown editing + preview + @mentions */

const TAG_CREATE_COLORS = ['#FE8029', '#0891B2', '#D97706', '#DC2626', '#16A34A', '#7C3AED', '#DB2777', '#6B7280'];

/* Shared class strings for the pickers/popovers below. */
const CLICK_OFF = 'fixed inset-0 z-[49]';
const POPOVER_PANEL = 'absolute inset-x-0 top-full z-50 mt-1 origin-top animate-motion-pop-in max-h-[200px] overflow-y-auto rounded-xl border border-border bg-card p-1.5 shadow-card-lg';
const POPOVER_ROW = 'flex w-full cursor-pointer items-center gap-2 rounded-lg border-0 bg-transparent px-2.5 py-[7px] text-left text-xs';
const OUTLINE_ROW_BTN = 'flex w-full cursor-pointer items-center gap-2 rounded-btn border-[1.5px] border-border bg-card px-3.5 py-2.5 text-left text-[13px]';
const HEADER_GHOST_BTN = 'flex cursor-pointer items-center rounded-lg border-0 bg-transparent p-1.5 text-muted-foreground';

/* Tag picker dropdown with inline create & delete */
function TagPicker({ tags, taskTags, onToggle, onAddTag, onRemoveTag }: { tags: Tag[]; taskTags: string[]; onToggle: (tagId: string) => void; onAddTag?: (tag: Tag) => void; onRemoveTag?: (tagId: string) => void }) {
  const [open, setOpen] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(TAG_CREATE_COLORS[0]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (showCreate && inputRef.current) inputRef.current.focus();
  }, [showCreate]);

  function handleCreate() {
    const name = newName.trim();
    if (!name || !onAddTag) return;
    const id = 'tag_' + Math.random().toString(36).slice(2, 8);
    onAddTag({ id, name, color: newColor });
    setNewName('');
    setShowCreate(false);
  }

  return (
    <Field label="Tags">
      <div className="relative">
        <button onClick={() => setOpen(o => !o)} className="flex w-full cursor-pointer items-center gap-1.5 rounded-btn border-[1.5px] border-border bg-card px-3 py-2 text-left">
          <TagIcon size={14} className="text-muted-foreground" />
          {taskTags.length > 0 ? (
            <div className="flex flex-1 flex-wrap gap-1">
              {taskTags.map(tagId => {
                const tag = tags.find(t => t.id === tagId);
                if (!tag) return null;
                return <TagPill key={tagId} tag={tag} size="md" />;
              })}
            </div>
          ) : (
            <span className="text-[13px] text-muted-foreground">Add tags…</span>
          )}
        </button>
        {open && (
          <>
            <div onClick={() => { setOpen(false); setShowCreate(false); }} className={CLICK_OFF} />
            <div className="absolute inset-x-0 top-full z-50 mt-1 origin-top animate-motion-pop-in max-h-[280px] overflow-y-auto rounded-btn border border-border bg-card p-1.5 shadow-card-lg">
              {tags.map(tag => (
                <div key={tag.id} className={cn('flex items-center gap-2 rounded-lg px-2 py-1.5', taskTags.includes(tag.id) ? 'bg-accent' : 'bg-transparent')}>
                  <div onClick={() => onToggle(tag.id)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                    <div className={cn('flex h-4 w-4 shrink-0 items-center justify-center rounded border-2', taskTags.includes(tag.id) ? 'border-primary bg-primary' : 'border-border bg-transparent')}>{taskTags.includes(tag.id) && <span className="text-[10px] leading-none text-white">&#10003;</span>}</div>
                    <span className="h-2.5 w-2.5 shrink-0 rounded-[3px] bg-(--data-color)" style={dataColorStyle(tag.color)} />
                    <span className="truncate text-xs text-foreground">{tag.name}</span>
                  </div>
                  {onRemoveTag && (
                    <button onClick={(e) => { e.stopPropagation(); onRemoveTag(tag.id); }} className="flex shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-0.5 text-ink-faint" title="Delete tag"><X size={12} /></button>
                  )}
                </div>
              ))}
              {tags.length === 0 && !showCreate && <div className="px-3 py-2 text-center text-xs text-muted-foreground">No tags yet. Create one below.</div>}
              {showCreate ? (
                <div className="mt-1 border-t border-border p-2">
                  <input ref={inputRef} value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleCreate(); if (e.key === 'Escape') { setShowCreate(false); setNewName(''); } }} placeholder="Tag name…" className="mb-1.5 w-full rounded-lg border-[1.5px] border-primary px-2.5 py-[7px] text-xs outline-none" />
                  <div className="flex items-center justify-between">
                    <div className="flex gap-1">
                      {TAG_CREATE_COLORS.map(c => (
                        <button key={c} onClick={() => setNewColor(c)} className={cn('flex h-[18px] w-[18px] cursor-pointer items-center justify-center rounded-md border-2 p-0 bg-(--data-color)', newColor === c ? 'border-foreground' : 'border-transparent')} style={dataColorStyle(c)} />
                      ))}
                    </div>
                    <div className="flex gap-1">
                      <button onClick={() => { setShowCreate(false); setNewName(''); }} className="cursor-pointer rounded-md border border-border bg-card px-2.5 py-[5px] text-[11.5px] text-muted-foreground">Cancel</button>
                      <button onClick={handleCreate} disabled={!newName.trim()} className={cn('rounded-md border-0 px-2.5 py-[5px] text-[11.5px] font-semibold text-white', newName.trim() ? 'cursor-pointer bg-primary' : 'cursor-not-allowed bg-border')}>Create</button>
                    </div>
                  </div>
                </div>
              ) : (
                onAddTag && (
                  <button onClick={() => setShowCreate(true)} className={cn('flex w-full cursor-pointer items-center gap-1.5 rounded-lg border-0 bg-transparent px-2 py-[7px] text-left text-xs font-semibold text-primary', tags.length > 0 && 'mt-0.5')}>
                    <Plus size={14} /> Create new tag
                  </button>
                )
              )}
            </div>
          </>
        )}
      </div>
    </Field>
  );
}

export function TaskDetailPanel({ task, projectName, allTasks, files = [], tags = [], comments = [], activity = [], parentTask, onClose, onUpdate, onAddSubtask, onNavigateToTask, onToggleTaskTag, onAddTag, onRemoveTag, onAddComment, onDeleteComment, onEditComment, onToggleReaction, onToggleFollower, timeLogs = [], onAddTimeLog, onDeleteTimeLog, currentUserId, customCols, onViewFile, onRemoveFile, onLinkFile, onAddFiles, onFileAttached, onDuplicateTaskWithOptions, onMoveToProject, projects, currentProjectId, onPromoteSubtask, onDemoteToSubtask, onSetTaskSection, sections = [], members = [] }: TaskDetailPanelProps) {
  const deps = task.deps.map(id => allTasks.find(t => t.id === id)).filter(Boolean) as Task[];
  const linkedTaskIdsFor = (file: FileItem) => file.linkedTaskIds ?? (file.linkedTaskId ? [file.linkedTaskId] : []);
  const taskFiles = files.filter(file => linkedTaskIdsFor(file).includes(task.id));
  const projectFiles = files.filter(file => !linkedTaskIdsFor(file).includes(task.id));
  const dueStatus = getDueDateStatus(task.dueDate, task.status);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showDuplicateDialog, setShowDuplicateDialog] = useState(false);
  const [showMoveProject, setShowMoveProject] = useState(false);
  const [showDemotePicker, setShowDemotePicker] = useState(false);
  const [showSectionPicker, setShowSectionPicker] = useState(false);
  const [showProjectFilePicker, setShowProjectFilePicker] = useState(false);
  const [cloudPickerOpen, setCloudPickerOpen] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const hasSubtasks = allTasks.some(t => t.parentId === task.id);
  const topLevelTasks = allTasks.filter(t => !t.parentId && t.id !== task.id);
  const otherProjects = projects ? Object.values(projects).filter(p => p.id !== currentProjectId) : [];

  /* Shared: files section — interactive with view, open provider, remove, attach */
  function handleOpenProviderFile(f: FileItem, e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    if (f.url) {
      window.open(f.url, '_blank', 'noopener,noreferrer');
    } else if (onViewFile) {
      onViewFile(f.id);
    }
  }

  const filesSection = (
    <Field label={`Attachments (${taskFiles.length})`}>
      <div className="flex flex-col gap-2">
        {taskFiles.length === 0 && (
          <div className="px-0.5 py-1.5 text-xs text-muted-foreground">
            No files attached to this task yet.
          </div>
        )}
        {taskFiles.map(f => (
          <div key={f.id} className="flex min-w-0 items-center gap-2.5 rounded-btn border border-border bg-gray-wash px-2.5 py-2">
            <FileThumbnail name={f.name} thumbnailUrl={f.thumbnailUrl} size="sm" />
            <span
              onClick={() => onViewFile && onViewFile(f.id)}
              className={cn('min-w-0 flex-1 truncate text-xs font-medium', onViewFile ? 'cursor-pointer text-teal' : 'cursor-default text-foreground')}
              title={f.name}
            >{f.name}</span>
            <div className="flex shrink-0 gap-0.5">
              <button onClick={(e) => handleOpenProviderFile(f, e)} title="Open in Cloud Drive" aria-label={`Open ${f.name} in your drive`} className="flex cursor-pointer items-center justify-center border-0 bg-transparent p-1 text-muted-foreground"><ExternalLink size={14} /></button>
              {onViewFile && (
                <button onClick={() => onViewFile(f.id)} title="Preview" aria-label={`Preview ${f.name}`} className="flex cursor-pointer items-center justify-center border-0 bg-transparent p-1 text-muted-foreground"><Eye size={14} /></button>
              )}
              {/* On a task, "remove" means take it off this task: the file
                  stays in the project's Files and in the person's drive.
                  Removing a file from the whole project lives on the Files
                  page. Only fall back to it when unlinking is unavailable. */}
              {onLinkFile ? (
                <button onClick={() => onLinkFile(f.id, task.id, false)} title="Remove from this task" aria-label={`Remove ${f.name} from this task`} className="flex cursor-pointer items-center justify-center border-0 bg-transparent p-1 text-red"><Trash2 size={14} /></button>
              ) : onRemoveFile && (
                <button onClick={() => onRemoveFile(f.id)} title="Remove from project" aria-label={`Remove ${f.name} from the project`} className="flex cursor-pointer items-center justify-center border-0 bg-transparent p-1 text-red"><Trash2 size={14} /></button>
              )}
            </div>
          </div>
        ))}

        {showProjectFilePicker && projectFiles.length > 0 && (
          <div className="mt-1 flex flex-col gap-1.5">
            <div className="text-[11px] font-bold uppercase tracking-[0.3px] text-muted-foreground">
              Project files
            </div>
            {projectFiles.slice(0, 5).map(f => {
              const linkedTaskIds = linkedTaskIdsFor(f);
              const linkedTasks = allTasks.filter(candidate => linkedTaskIds.includes(candidate.id));
              return (
                <div key={f.id} className="flex items-center gap-2 rounded-lg border border-border bg-card px-2 py-[7px]">
                  <FileThumbnail name={f.name} thumbnailUrl={f.thumbnailUrl} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-foreground">{f.name}</div>
                    {linkedTasks.length > 0 ? (
                      <div className="text-[11px] text-muted-foreground">
                        Also used by {linkedTasks.length === 1 ? linkedTasks[0].name : `${linkedTasks.length} tasks`}
                      </div>
                    ) : (
                      <div className="text-[11px] text-muted-foreground">Ready to attach</div>
                    )}
                  </div>
                  {onLinkFile ? (
                    <button
                      onClick={() => onLinkFile(f.id, task.id, true)}
                      className="cursor-pointer whitespace-nowrap rounded-lg border-0 bg-accent px-2.5 py-1.5 text-[11.5px] font-bold text-primary"
                    >
                      Attach
                    </button>
                  ) : (
                    <span className="whitespace-nowrap text-[11px] text-muted-foreground">
                      Unavailable
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {onAddFiles && (
          <DeviceFilePicker
            busy={uploadingFiles}
            onSelect={async (picked) => {
              setUploadingFiles(true);
              try { await onAddFiles(picked); } finally { setUploadingFiles(false); }
            }}
          />
        )}

        <button
          onClick={() => {
            if (showProjectFilePicker) {
              setCloudPickerOpen(true);
            } else {
              setShowProjectFilePicker(true);
            }
          }}
          className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-btn border-[1.5px] border-dashed border-primary bg-accent px-3 py-2 text-xs font-semibold text-primary"
        >
          <Plus size={14} /> {showProjectFilePicker ? 'Choose from Google Drive' : 'Attach an existing file'}
        </button>
      </div>
    </Field>
  );

  const cloudPickerSection = (
    <CloudFilePickerModal
      projectId={task.projectId}
      taskId={task.id}
      isOpen={cloudPickerOpen}
      inline
      onClose={() => setCloudPickerOpen(false)}
      onFileAttached={() => onFileAttached?.()}
    />
  );

  /* Shared: parent task field */
  const tasksById = new Map(allTasks.map(t => [t.id, t]));
  const parentCandidates = allTasks.filter(candidate => {
    const visited = new Set<string>([task.id]);
    let current: Task | undefined = candidate;
    while (current) {
      if (visited.has(current.id)) return false;
      visited.add(current.id);
      current = current.parentId ? tasksById.get(current.parentId) : undefined;
    }
    return true;
  });
  const parentTaskField = (
    <Field label="Parent task">
      <select value={task.parentId || ''} onChange={e => onUpdate({parentId:e.target.value || null})} className={selectClasses}>
        <option value="">None (top-level task)</option>
        {parentCandidates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      {parentTask && onNavigateToTask && <button type="button" onClick={() => onNavigateToTask(parentTask.id)} className="mt-2 text-xs font-semibold text-primary">Open parent task</button>}
    </Field>
  );

  /* Shared: subtasks section */
  const subtasksSection = (
    <SubtasksSection taskId={task.id} tasks={allTasks} onOpenTask={id => onNavigateToTask && onNavigateToTask(id)} onAddSubtask={pid => onAddSubtask && onAddSubtask(pid)} />
  );

  /* Shared: due date field */
  const dueDateField = (
    <Field label="Due date">
      <div className="flex items-center gap-2">
        <input type="date" min={toDateInputValue(task.start)||undefined} value={toDateInputValue(task.dueDate)} onChange={e => { const value=e.target.value; if(value&&task.start&&differenceInDateOnlyDays(value,task.start)<0){toast.error("Due date cannot precede start date");return;} onUpdate({ dueDate:value }); }} className={cn(selectClasses, 'flex-1')} />
        {task.dueDate && dueStatus !== 'none' && (
          <span className={cn('whitespace-nowrap rounded-full px-2.5 py-[3px] text-[11px] font-bold', DUE_CHIP_CLASSES[dueStatus])}>{dueDateOffsetLabel(task.dueDate, task.status)}</span>
        )}
      </div>
    </Field>
  );

  /* Shared: comments section */
  const commentsSection = onAddComment ? (
    <CommentsSection taskId={task.id} comments={comments} activity={activity} files={files} onViewFile={onViewFile} onUploadFiles={onAddFiles} onAddComment={onAddComment || (() => {})} onDeleteComment={onDeleteComment || (() => {})} onEditComment={onEditComment} onToggleReaction={onToggleReaction} currentUserId={currentUserId} />
  ) : null;

  /* Shared: followers section */
  const followersSection = onToggleFollower ? (
    <FollowersSection followerIds={task.followers || []} onToggle={(uid) => onToggleFollower(task.id, uid)} currentUserId={currentUserId} members={members} />
  ) : null;

  /* Shared: time tracking section */
  const timeTrackingSection = onAddTimeLog ? (
    <TimeTrackingSection timeLogs={timeLogs} onAdd={(mins, note) => onAddTimeLog(task.id, mins, note)} onDelete={onDeleteTimeLog || (() => {})} />
  ) : null;

  /* Shared: story points field.
   *
   * Story points have no backend API yet — clicking a value would just be
   * dropped by `taskToApiPayload` (it only persists fields that have a
   * corresponding column on the Task table). Surface an info toast instead
   * of silently no-op'ing so the user knows the click didn't persist. */
  const STORY_POINT_OPTIONS = [1, 2, 3, 5, 8, 13, 21];
  const storyPointsSection = (
    <Field label="Story Points">
      <div className="flex flex-wrap gap-1.5">
        {STORY_POINT_OPTIONS.map(sp => (
          <button
            key={sp}
            onClick={() => toast.info('Story points are not yet available')}
            className={cn(
              'flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-btn border-2 text-sm font-bold transition-colors duration-150',
              task.storyPoints === sp ? 'border-primary bg-accent text-primary' : 'border-border bg-card text-foreground',
            )}
          >{sp}</button>
        ))}
      </div>
    </Field>
  );

  /* Shared: custom fields section */
  const customFieldsSection = customCols && customCols.length > 0 ? (
    <Field label="Custom Fields">
      <div className="flex flex-col gap-2.5">
        {customCols.map(col => {
          const val = (task.customFields || {})[col.key] || '';
          const set = (v: string) => onUpdate({ customFields: { ...(task.customFields || {}), [col.key]: v } });
          return (
            <div key={col.key} className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-foreground">{col.label}</span>
              {col.type === 'number' ? (
                <input type="number" value={val} onChange={e => set(e.target.value)} className={selectClasses} placeholder={`Enter ${col.label.toLowerCase()}`} />
              ) : col.type === 'date' ? (
                <input type="date" value={toDateInputValue(val)} onChange={e => set(e.target.value)} className={selectClasses} />
              ) : (
                <input type="text" value={val} onChange={e => set(e.target.value)} className={selectClasses} placeholder={`Enter ${col.label.toLowerCase()}`} />
              )}
            </div>
          );
        })}
      </div>
    </Field>
  ) : null;

  /* Shared: recurrence picker */
  const recurrenceField = (
    <Field label="Recurrence">
      <PlatformDropdown
        ariaLabel="Recurrence"
        value={task.recurrence || ''}
        onChange={value => onUpdate({ recurrence: value || null })}
        options={[{ value: '', label: 'None' }, { value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }]}
      />
    </Field>
  );

  /* Shared: section assignment */
  const sectionField = onSetTaskSection && sections && sections.length > 0 ? (
    <Field label="Section">
      <div className="relative">
        <button
          onClick={() => setShowSectionPicker(o => !o)}
          className={cn(OUTLINE_ROW_BTN, task.sectionId ? 'text-foreground' : 'text-muted-foreground')}
        >
          {task.sectionId
            ? (sections.find(s => s.id === task.sectionId)?.name || 'Unknown section')
            : 'No section'}
        </button>
        {showSectionPicker && (
          <>
            <div onClick={() => setShowSectionPicker(false)} className={CLICK_OFF} />
            <div className={POPOVER_PANEL}>
              <button onClick={() => { onSetTaskSection(task.id, null); setShowSectionPicker(false); }} className={cn(POPOVER_ROW, !task.sectionId ? 'text-primary' : 'text-foreground')}>
                <span className="h-2 w-2 shrink-0 rounded-[2px] bg-muted-foreground" />
                No section
              </button>
              {sections.map(s => (
                <button key={s.id} onClick={() => { onSetTaskSection(task.id, s.id); setShowSectionPicker(false); }} className={cn(POPOVER_ROW, task.sectionId === s.id ? 'text-primary' : 'text-foreground')}>
                  <span className={cn('h-2 w-2 shrink-0 rounded-[2px]', task.sectionId === s.id ? 'bg-primary' : 'bg-border')} />
                  {s.name}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </Field>
  ) : null;

  /* Shared: tags section */
  const tagsSection = onToggleTaskTag ? (
    <TagPicker tags={tags} taskTags={task.tags || []} onToggle={tagId => onToggleTaskTag(task.id, tagId)} onAddTag={onAddTag} onRemoveTag={onRemoveTag} />
  ) : null;

  /* ---- Shared action dialogs (rendered for both mobile and desktop) ---- */
  const actionDialogs = (
    <>
      {showDuplicateDialog && onDuplicateTaskWithOptions && (
        <DuplicateTaskDialog
          taskName={task.name}
          hasSubtasks={hasSubtasks}
          hasComments={comments.length > 0}
          hasAttachments={taskFiles.length > 0}
          onConfirm={(opts) => { onDuplicateTaskWithOptions(task.id, opts); setShowDuplicateDialog(false); }}
          onCancel={() => setShowDuplicateDialog(false)}
        />
      )}
      {/* #32: Move to project dropdown (desktop) */}
      {showMoveProject && onMoveToProject && otherProjects.length > 0 && (
        <>
          <div onClick={() => setShowMoveProject(false)} className={CLICK_OFF} />
          <div className="fixed top-1/2 left-1/2 z-50 -translate-x-1/2 -translate-y-1/2 animate-motion-pop-in min-w-[220px] rounded-xl border border-border bg-card p-1.5 shadow-card-lg">
            <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-bold tracking-[0.5px] text-muted-foreground">MOVE TO PROJECT</div>
            {otherProjects.map(p => (
              <button key={p.id} onClick={() => { onMoveToProject(task.id, p.id); setShowMoveProject(false); }} className={cn(POPOVER_ROW, 'text-foreground')}>
                <span className="h-2.5 w-2.5 shrink-0 rounded-[3px] bg-(--data-color)" style={dataColorStyle(p.color)} />{p.name}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );

  return (
    <TaskWorkspace title="Task details" subtitle={projectName || 'Task workspace'} onClose={onClose} actions={<>
      <StatusPill status={task.status}/>
      {onDuplicateTaskWithOptions && <button type="button" onClick={()=>setShowDuplicateDialog(true)} className={HEADER_GHOST_BTN} title="Duplicate" aria-label="Duplicate task"><Copy size={18}/></button>}
      {onMoveToProject && otherProjects.length > 0 && <button type="button" onClick={()=>setShowMoveProject(o=>!o)} className={HEADER_GHOST_BTN} title="Move to project" aria-label="Move to project"><FolderInput size={18}/></button>}
    </>} footer={<><p className="mr-auto text-xs text-muted-foreground">Changes to task properties are saved as you edit.</p><button type="button" onClick={onClose} className="min-h-11 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground">Done</button></>}>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-5">
          <TaskWorkspaceSection title="Task details">
            <Field label="Task name"><input key={task.id+task.name} defaultValue={task.name} maxLength={200} className={cn(selectClasses,'text-base font-semibold text-foreground')} onBlur={e=>{const value=e.target.value.trim();if(value && value!==task.name)onUpdate({name:value});else e.target.value=task.name;}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}}/></Field>
            <MarkdownDescription value={task.description} onUpdate={desc=>onUpdate({description:desc || ''})}/>
            {tagsSection}
            {parentTaskField}
            {subtasksSection}
            {deps.length > 0 && <Field label="Dependencies"><div className="flex flex-col gap-2">{deps.map(d=><button key={d.id} type="button" onClick={()=>onNavigateToTask?.(d.id)} className="flex items-center gap-2 border-b border-border py-2 text-left text-sm text-foreground hover:text-primary"><Link2 size={14} className="text-muted-foreground"/>{d.name}<span className="ml-auto text-xs text-muted-foreground">{STATUS_META[d.status]?.label}</span></button>)}</div></Field>}
            {task.parentId && onPromoteSubtask && <button type="button" onClick={()=>onPromoteSubtask(task.id)} className={cn(OUTLINE_ROW_BTN,'mb-2 text-foreground')}><ArrowUpCircle size={16} className="text-primary"/> Promote to top-level task</button>}
            {!task.parentId && onDemoteToSubtask && topLevelTasks.length>0 && <div className="relative mb-2"><button type="button" onClick={()=>setShowDemotePicker(o=>!o)} className={cn(OUTLINE_ROW_BTN,'text-foreground')}><ArrowDownCircle size={16} className="text-primary"/> Convert to subtask</button>{showDemotePicker&&<><div onClick={()=>setShowDemotePicker(false)} className={CLICK_OFF}/><div className={POPOVER_PANEL}>{topLevelTasks.map(t=><button key={t.id} type="button" onClick={()=>{onDemoteToSubtask(task.id,t.id);setShowDemotePicker(false);}} className={cn(POPOVER_ROW,'text-foreground')}>{t.name}</button>)}</div></>}</div>}
          </TaskWorkspaceSection>
          <TaskWorkspaceSection title="Files and attachments">{filesSection}{cloudPickerSection}</TaskWorkspaceSection>
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <TaskWorkspaceSection title="Properties">
            <div className="grid gap-x-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              <Field label="Status"><PlatformDropdown ariaLabel="Status" value={task.status} onChange={value=>onUpdate({status:value as TaskStatus,progress:value==='done'?100:task.status==='done'?0:task.progress})} options={['backlog','in_progress','review','done'].map(s=>({value:s,label:STATUS_META[s]?.label||s}))}/></Field>
              <Field label="Priority"><PlatformDropdown ariaLabel="Priority" value={task.priority} onChange={value=>onUpdate({priority:value as TaskPriority})} options={Object.entries(PRIORITY_META).map(([value,option])=>({value,label:option.label}))}/></Field>
              <Field label="Assignee"><PlatformDropdown ariaLabel="Assignee" value={task.assignee} onChange={value=>onUpdate({assignee:value})} searchable options={[{value:'',label:'Unassigned'},...members.map(member=>({value:member.id,label:member.name}))]}/></Field>
              {recurrenceField}{sectionField}
            </div>
            <label className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground"><input type="checkbox" checked={!!task.milestone} onChange={e=>onUpdate({milestone:e.target.checked})} className="size-4 accent-primary"/><Diamond size={15}/> Mark as milestone</label>
            <Field label={'Progress — '+task.progress+'%'}><input type="range" min={0} max={100} step={5} value={task.progress} onChange={e=>{const val=Number(e.target.value);onUpdate({progress:val,status:val===100?'done':task.status==='done'?'in_progress':task.status});}} className="w-full accent-primary"/></Field>
            {storyPointsSection}{customFieldsSection}
          </TaskWorkspaceSection>
          <TaskWorkspaceSection title="Schedule">
            <div className="grid gap-x-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              <Field label="Start date"><input type="date" value={toDateInputValue(task.start)} max={toDateInputValue(task.dueDate)||undefined} onChange={e=>{const value=e.target.value;if(value&&task.dueDate&&differenceInDateOnlyDays(task.dueDate,value)<0){toast.error('Start date cannot be after the due date');return;}onUpdate({start:value});}} className={selectClasses}/></Field>
              {dueDateField}
              <Field label="Duration (days)"><input key={task.id+String(task.duration)} type="number" min={1} step={1} defaultValue={Math.max(1,task.duration)} onBlur={e=>{const n=Number(e.target.value);if(Number.isSafeInteger(n)&&n>=1&&n!==task.duration)onUpdate({duration:n});else e.target.value=String(Math.max(1,task.duration));}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}} className={selectClasses}/></Field>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground"><Calendar size={15}/>{task.start?fmtRange(task.start,task.duration):'No start date'}</div>
          </TaskWorkspaceSection>
          <TaskWorkspaceSection title="Talent"><TaskTalentPanel taskId={task.id} taskTitle={task.name} projectId={task.projectId}/></TaskWorkspaceSection>
        </div>
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-2 xl:col-span-1">
          <TaskWorkspaceSection title="Collaboration">{followersSection}{commentsSection}</TaskWorkspaceSection>
          {timeTrackingSection && <TaskWorkspaceSection title="Time tracking">{timeTrackingSection}</TaskWorkspaceSection>}
        </div>
      </div>
      {actionDialogs}
    </TaskWorkspace>
  );
}
