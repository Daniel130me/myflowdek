'use client';

import React, { useState, useRef, useEffect } from 'react';
import { X, ArrowLeft, Calendar, Link2, Diamond, Repeat, Tag as TagIcon, Plus, Trash2, Eye, ExternalLink, Copy, FolderInput, ArrowUpCircle, ArrowDownCircle } from 'lucide-react';
import { toast } from 'sonner';
import { STATUS_META, PRIORITY_META, fmtRange, getDueDateStatus, dueDateOffsetLabel, type Task, type FileItem, type Tag, type Comment, type ActivityEntry, type TimeLog, type CustomColumn, type TaskStatus, type TaskPriority, type MemberInfo } from '@/features/flowdeck/model';
import { DUE_CHIP_CLASSES, dataColorStyle } from '@/features/flowdeck/model/palette';
import { useViewport } from '../../hooks/useViewport';
import { StatusPill } from '../ui/StatusPill';
import { FileThumbnail } from '../ui/FileThumbnail';
import { Field } from '../ui/Field';
import { Modal } from '../ui/Modal';
import { SubtasksSection } from '../ui/SubtasksSection';
import { TagPill, CommentsSection, FollowersSection, TimeTrackingSection, DuplicateTaskDialog, MarkdownDescription } from '../ui';
import { selectClasses } from '../ui/styles';
import { toDateInputValue } from '@/shared/utils/date-only';
import { CloudFilePickerModal } from './CloudFilePickerModal';
import { TaskTalentPanel } from '@/features/talent/TaskTalentPanel';
import { PlatformDropdown } from '@/components/ui/platform-dropdown';
import { cn } from '@/lib/utils';

interface TaskDetailPanelProps {
  task: Task;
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
  onAddFiles?: (files: File[]) => void;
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
const POPOVER_PANEL = 'absolute inset-x-0 top-full z-50 mt-1 max-h-[200px] overflow-y-auto rounded-xl border border-border bg-card p-1.5 shadow-card-lg';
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
            <span className="text-[13px] text-muted-foreground">Add tags\u2026</span>
          )}
        </button>
        {open && (
          <>
            <div onClick={() => { setOpen(false); setShowCreate(false); }} className={CLICK_OFF} />
            <div className="absolute inset-x-0 top-full z-50 mt-1 max-h-[280px] overflow-y-auto rounded-btn border border-border bg-card p-1.5 shadow-card-lg">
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
                  <input ref={inputRef} value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleCreate(); if (e.key === 'Escape') { setShowCreate(false); setNewName(''); } }} placeholder="Tag name\u2026" className="mb-1.5 w-full rounded-lg border-[1.5px] border-primary px-2.5 py-[7px] text-xs outline-none" />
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

export function TaskDetailPanel({ task, allTasks, files = [], tags = [], comments = [], activity = [], parentTask, onClose, onUpdate, onAddSubtask, onNavigateToTask, onToggleTaskTag, onAddTag, onRemoveTag, onAddComment, onDeleteComment, onEditComment, onToggleReaction, onToggleFollower, timeLogs = [], onAddTimeLog, onDeleteTimeLog, currentUserId, customCols, onViewFile, onRemoveFile, onLinkFile, onAddFiles, onFileAttached, onDuplicateTaskWithOptions, onMoveToProject, projects, currentProjectId, onPromoteSubtask, onDemoteToSubtask, onSetTaskSection, sections = [], members = [] }: TaskDetailPanelProps) {
  const { isMobile } = useViewport();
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
              <button onClick={(e) => handleOpenProviderFile(f, e)} title="Open in Cloud Drive" className="flex cursor-pointer items-center justify-center border-0 bg-transparent p-1 text-muted-foreground"><ExternalLink size={14} /></button>
              {onViewFile && (
                <button onClick={() => onViewFile(f.id)} title="Preview" className="flex cursor-pointer items-center justify-center border-0 bg-transparent p-1 text-muted-foreground"><Eye size={14} /></button>
              )}
              {onRemoveFile && (
                <button onClick={() => onRemoveFile(f.id)} title="Remove" className="flex cursor-pointer items-center justify-center border-0 bg-transparent p-1 text-red"><Trash2 size={14} /></button>
              )}
              {onLinkFile && (
                <button onClick={() => onLinkFile(f.id, task.id, false)} title="Unlink from this task" className="flex cursor-pointer items-center justify-center border-0 bg-transparent p-1 text-muted-foreground"><Link2 size={14} /></button>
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
          <Plus size={14} /> {showProjectFilePicker ? 'Add more' : 'Add attachment'}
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
  const parentTaskField = parentTask ? (
    <Field label="Parent task">
      <div onClick={() => onNavigateToTask && onNavigateToTask(parentTask.id)} className={cn('rounded-btn border-[1.5px] border-border px-3.5 py-2.5 text-[13.5px] font-medium text-teal', onNavigateToTask ? 'cursor-pointer' : 'cursor-default')}>{parentTask.name}</div>
    </Field>
  ) : null;

  /* Shared: subtasks section */
  const subtasksSection = (
    <SubtasksSection taskId={task.id} tasks={allTasks} onOpenTask={id => onNavigateToTask && onNavigateToTask(id)} onAddSubtask={pid => onAddSubtask && onAddSubtask(pid)} />
  );

  /* Shared: due date field */
  const dueDateField = (
    <Field label="Due date">
      <div className="flex items-center gap-2">
        <input type="date" value={toDateInputValue(task.dueDate)} onChange={e => onUpdate({ dueDate: e.target.value || undefined })} className={cn(selectClasses, 'flex-1')} />
        {task.dueDate && dueStatus !== 'none' && (
          <span className={cn('whitespace-nowrap rounded-full px-2.5 py-[3px] text-[11px] font-bold', DUE_CHIP_CLASSES[dueStatus])}>{dueDateOffsetLabel(task.dueDate, task.status)}</span>
        )}
      </div>
    </Field>
  );

  /* Shared: comments section */
  const commentsSection = onAddComment ? (
    <CommentsSection taskId={task.id} comments={comments} activity={activity} files={files} onViewFile={onViewFile} onAddComment={onAddComment || (() => {})} onDeleteComment={onDeleteComment || (() => {})} onEditComment={onEditComment} onToggleReaction={onToggleReaction} currentUserId={currentUserId} />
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
        onChange={value => onUpdate({ recurrence: (value || undefined) as string | undefined })}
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
      {showMoveProject && onMoveToProject && otherProjects.length > 0 && !isMobile && (
        <>
          <div onClick={() => setShowMoveProject(false)} className={CLICK_OFF} />
          <div className="fixed top-1/2 left-1/2 z-50 -translate-x-1/2 -translate-y-1/2 min-w-[220px] rounded-xl border border-border bg-card p-1.5 shadow-card-lg">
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

  /* Mobile: full-screen panel */
  if (isMobile) {
    return (
      <Modal open onClose={onClose} label="Task details" variant="full" zIndex={70}>
      <div className="flex min-h-full flex-col bg-card">
        <div className="flex shrink-0 items-center gap-3 border-b border-border bg-card px-4 py-3">
          <button onClick={onClose} className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-btn border-0 bg-transparent p-1.5 text-foreground"><ArrowLeft size={20} /></button>
          <span className="min-w-0 flex-1 truncate text-[15px] font-bold">Task details</span>
          <StatusPill status={task.status} />
          {onDuplicateTaskWithOptions && (
            <button onClick={(e) => { e.stopPropagation(); setShowDuplicateDialog(true); }} title="Duplicate" className={HEADER_GHOST_BTN}><Copy size={18} /></button>
          )}
          {onMoveToProject && otherProjects.length > 0 && (
            <button onClick={(e) => { e.stopPropagation(); setShowMoveProject(o => !o); }} title="Move to project" className={HEADER_GHOST_BTN}><FolderInput size={18} /></button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          {task.milestone && (<span className="mb-3 inline-flex items-center gap-1 rounded-full bg-accent px-3 py-[5px] text-[11px] font-bold text-primary"><Diamond size={10} /> Milestone</span>)}
          {task.recurrence && (<span className="mb-3 ml-1.5 inline-flex items-center gap-1 rounded-full bg-teal-soft px-3 py-[5px] text-[11px] font-bold capitalize text-teal"><Repeat size={10} /> {task.recurrence}</span>)}
          <h2 className={cn('mb-5 text-xl leading-tight tracking-[-0.3px]', task.bold ? 'font-extrabold' : 'font-bold')}>{task.name}</h2>
          <MarkdownDescription value={task.description} onUpdate={desc => onUpdate({ description: desc })} />
          {tagsSection}
          {parentTaskField}
          {subtasksSection}
          <Field label="Status"><PlatformDropdown ariaLabel="Status" value={task.status} onChange={value => onUpdate({ status: value as TaskStatus, progress: value === 'done' ? 100 : task.progress })} options={['backlog', 'in_progress', 'review', 'done'].map(s => ({ value: s, label: STATUS_META[s]?.label || s }))} /></Field>
          <Field label="Assignee"><PlatformDropdown ariaLabel="Assignee" value={task.assignee} onChange={value => onUpdate({ assignee: value })} searchable options={members.map(member => ({ value: member.id, label: member.name }))} /></Field>
          <TaskTalentPanel taskId={task.id} taskTitle={task.name} projectId={currentProjectId ?? ''} />
          <Field label="Priority"><PlatformDropdown ariaLabel="Priority" value={task.priority} onChange={value => onUpdate({ priority: value as TaskPriority })} options={Object.entries(PRIORITY_META).map(([value, option]) => ({ value, label: option.label }))} /></Field>
          {dueDateField}
          {recurrenceField}
          {sectionField}
          <Field label={`Progress \u2014 ${task.progress}%`}><input type="range" min={0} max={100} step={5} value={task.progress} onChange={e => { const val = Number(e.target.value); onUpdate({ progress: val, status: val === 100 ? 'done' : task.status === 'done' ? 'in_progress' : task.status }); }} className="w-full accent-primary" /></Field>
          <Field label="Dates"><div className="flex items-center gap-2 text-sm text-foreground"><Calendar size={16} className="text-muted-foreground" /> {fmtRange(task.start, task.duration)} <span className="text-muted-foreground">({task.duration}d)</span></div></Field>
          {storyPointsSection}
          {customFieldsSection}
          {deps.length > 0 && (<Field label="Dependencies"><div className="flex flex-col gap-2">{deps.map(d => (<div key={d.id} className="flex items-center gap-2 border-b border-border py-2 text-[13px]"><Link2 size={14} className="text-muted-foreground" /> {d.name}</div>))}</div></Field>)}
          {/* #33: Promote / Demote actions */}
          {task.parentId && onPromoteSubtask && (
            <button onClick={() => onPromoteSubtask(task.id)} className={cn(OUTLINE_ROW_BTN, 'mb-2 text-foreground')}>
              <ArrowUpCircle size={16} className="text-primary" /> Promote to top-level task
            </button>
          )}
          {!task.parentId && onDemoteToSubtask && topLevelTasks.length > 0 && (
            <div className="relative mb-2">
              <button onClick={() => setShowDemotePicker(o => !o)} className={cn(OUTLINE_ROW_BTN, 'text-foreground')}>
                <ArrowDownCircle size={16} className="text-primary" /> Convert to subtask
              </button>
              {showDemotePicker && (
                <>
                  <div onClick={() => setShowDemotePicker(false)} className={CLICK_OFF} />
                  <div className={POPOVER_PANEL}>
                    {topLevelTasks.map(t => (
                      <button key={t.id} onClick={() => { onDemoteToSubtask(task.id, t.id); setShowDemotePicker(false); }} className={cn(POPOVER_ROW, 'text-foreground')}>{t.name}</button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
          {/* #32: Move to project (mobile) */}
          {onMoveToProject && otherProjects.length > 0 && (
            <div className="relative mb-2">
              <button onClick={() => setShowMoveProject(o => !o)} className={cn(OUTLINE_ROW_BTN, 'text-foreground')}>
                <FolderInput size={16} className="text-teal" /> Move to project
              </button>
              {showMoveProject && (
                <>
                  <div onClick={() => setShowMoveProject(false)} className={CLICK_OFF} />
                  <div className={POPOVER_PANEL}>
                    {otherProjects.map(p => (
                      <button key={p.id} onClick={() => { onMoveToProject(task.id, p.id); setShowMoveProject(false); }} className={cn(POPOVER_ROW, 'text-foreground')}>
                        <span className="h-2.5 w-2.5 shrink-0 rounded-[3px] bg-(--data-color)" style={dataColorStyle(p.color)} />{p.name}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
          {filesSection}
          {cloudPickerSection}
          {timeTrackingSection}
          {followersSection}
          {commentsSection}
        </div>
      </div>
    {actionDialogs}
    </Modal>
    );
  }

  /* Desktop: slide-over panel */
  return (
    <Modal open onClose={onClose} label="Task details" variant="right-panel" zIndex={70}>
        <div className="mb-4 flex items-start justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusPill status={task.status} />
            {task.milestone && (<span className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-primary"><Diamond size={10} /> Milestone</span>)}
            {task.recurrence && (<span className="inline-flex items-center gap-1 rounded-full bg-teal-soft px-2.5 py-1 text-[11px] font-bold capitalize text-teal"><Repeat size={10} /> {task.recurrence}</span>)}
            {task.color && <span className="h-3.5 w-3.5 rounded-[10px] bg-(--data-color)" style={dataColorStyle(task.color)} title="Colour tag" />}
          </div>
          <div className="flex items-center gap-0.5">
            {onDuplicateTaskWithOptions && (
              <button onClick={() => setShowDuplicateDialog(true)} title="Duplicate" className={HEADER_GHOST_BTN}><Copy size={16} /></button>
            )}
            {onMoveToProject && otherProjects.length > 0 && (
              <button onClick={() => setShowMoveProject(o => !o)} title="Move to project" className={HEADER_GHOST_BTN}><FolderInput size={16} /></button>
            )}
            <button onClick={onClose} className="cursor-pointer border-0 bg-transparent p-1"><X size={18} /></button>
          </div>
        </div>
        <h2 className={cn('mb-4 text-lg leading-tight', task.bold ? 'font-extrabold' : 'font-bold')}>{task.name}</h2>
        <MarkdownDescription value={task.description} onUpdate={desc => onUpdate({ description: desc })} />
        {tagsSection}
        {parentTaskField}
        {subtasksSection}
        <Field label="Status"><PlatformDropdown ariaLabel="Status" value={task.status} onChange={value => onUpdate({ status: value as TaskStatus, progress: value === 'done' ? 100 : task.progress })} options={['backlog', 'in_progress', 'review', 'done'].map(s => ({ value: s, label: STATUS_META[s]?.label || s }))} /></Field>
        <Field label="Assignee"><PlatformDropdown ariaLabel="Assignee" value={task.assignee} onChange={value => onUpdate({ assignee: value })} searchable options={members.map(member => ({ value: member.id, label: member.name }))} /></Field>
        <TaskTalentPanel taskId={task.id} taskTitle={task.name} projectId={currentProjectId ?? ''} />
        <Field label="Priority"><PlatformDropdown ariaLabel="Priority" value={task.priority} onChange={value => onUpdate({ priority: value as TaskPriority })} options={Object.entries(PRIORITY_META).map(([value, option]) => ({ value, label: option.label }))} /></Field>
        {dueDateField}
        {recurrenceField}
        {sectionField}
        <Field label={`Progress \u2014 ${task.progress}%`}><input type="range" min={0} max={100} step={5} value={task.progress} onChange={e => { const val = Number(e.target.value); onUpdate({ progress: val, status: val === 100 ? 'done' : task.status === 'done' ? 'in_progress' : task.status }); }} className="w-full accent-primary" /></Field>
        <Field label="Dates"><div className="flex items-center gap-2 text-[13px] text-foreground"><Calendar size={14} className="text-muted-foreground" /> {fmtRange(task.start, task.duration)} <span className="text-muted-foreground">({task.duration}d)</span></div></Field>
        {storyPointsSection}
        {customFieldsSection}
        {deps.length > 0 && (<Field label="Dependencies"><div className="flex flex-col gap-1.5">{deps.map(d => (<div key={d.id} className="flex items-center gap-1.5 text-xs"><Link2 size={12} className="text-muted-foreground" /> {d.name}</div>))}</div></Field>)}
        {/* #33: Promote / Demote (desktop) */}
        {task.parentId && onPromoteSubtask && (
          <button onClick={() => onPromoteSubtask(task.id)} className={cn(OUTLINE_ROW_BTN, 'mb-2 text-foreground')}>
            <ArrowUpCircle size={16} className="text-primary" /> Promote to top-level task
          </button>
        )}
        {!task.parentId && onDemoteToSubtask && topLevelTasks.length > 0 && (
          <div className="relative mb-2">
            <button onClick={() => setShowDemotePicker(o => !o)} className={cn(OUTLINE_ROW_BTN, 'text-foreground')}>
              <ArrowDownCircle size={16} className="text-primary" /> Convert to subtask
            </button>
            {showDemotePicker && (
              <>
                <div onClick={() => setShowDemotePicker(false)} className={CLICK_OFF} />
                <div className={POPOVER_PANEL}>
                  {topLevelTasks.map(t => (
                    <button key={t.id} onClick={() => { onDemoteToSubtask(task.id, t.id); setShowDemotePicker(false); }} className={cn(POPOVER_ROW, 'text-foreground')}>{t.name}</button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
        {filesSection}
        {cloudPickerSection}
        {timeTrackingSection}
        {followersSection}
        {commentsSection}
    {actionDialogs}
    </Modal>
  );
}
