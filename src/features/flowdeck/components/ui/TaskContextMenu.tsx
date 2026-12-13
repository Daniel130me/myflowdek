'use client';

import React from 'react';
import {
  ContextMenu, ContextMenuTrigger, ContextMenuContent,
  ContextMenuItem, ContextMenuSeparator, ContextMenuSub,
  ContextMenuSubTrigger, ContextMenuSubContent, ContextMenuCheckboxItem,
  ContextMenuShortcut, ContextMenuLabel,
} from '@/components/ui/context-menu';
import {
  Trash2, Copy, CheckSquare, Square, Flag,
  ArrowUpCircle, ArrowDownCircle, Tag as TagIcon, Play, Eye, FolderInput, ArrowRightToLine, Repeat, LayoutList,
} from 'lucide-react';
import { STATUS_META, STATUS_ORDER, PRIORITY_META, type Task, type Tag, type Project, type TaskStatus, type TaskPriority } from '@/features/flowdeck/model';
import { dataColorStyle } from '@/features/flowdeck/model/palette';
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog';
import { cn } from '@/lib/utils';

/* Dot colors for the status/priority submenus — the fg tokens behind each
 * STATUS_PILL_CLASSES pair and the PRIORITY_TEXT_CLASSES colors, expressed as
 * backgrounds (the old inline `meta.color` values were exactly these). */
const STATUS_DOT_CLASSES: Record<TaskStatus, string> = {
  backlog: 'bg-status-backlog-fg',
  in_progress: 'bg-status-progress-fg',
  review: 'bg-status-review-fg',
  done: 'bg-status-done-fg',
};
const PRIORITY_DOT_CLASSES: Record<TaskPriority, string> = {
  low: 'bg-muted-foreground',
  medium: 'bg-teal',
  high: 'bg-amber',
  urgent: 'bg-red',
};
const CHECK_MARK_CLASSES = 'ml-auto text-[11px] text-muted-foreground';

interface TaskContextMenuProps {
  task: Task;
  tags?: Tag[];
  projects?: Record<string, Project>;
  currentProjectId?: string | null;
  children: React.ReactNode;
  /* actions */
  onOpenTask: (id: string) => void;
  onToggleComplete: (id: string) => void;
  onUpdateTask: (id: string, patch: Partial<Task>) => void;
  onDeleteTask: (id: string) => void;
  onDuplicateTask?: (id: string) => void;
  onToggleTag?: (taskId: string, tagId: string) => void;
  /* #32: Move to project */
  onMoveToProject?: (taskId: string, targetProjectId: string) => void;
  /* #33: Promote / Demote */
  onPromoteSubtask?: (taskId: string) => void;
  onDemoteToSubtask?: (taskId: string, newParentId: string) => void;
  allTasks?: Task[];
  /* #31: Recurrence */
  onSetRecurrence?: (taskId: string, recurrence: string | undefined) => void;
  /* #35: Sections */
  sections?: { id: string; name: string }[];
  onSetTaskSection?: (taskId: string, sectionId: string | null) => void;
}

export function TaskContextMenu({
  task, tags = [], projects, currentProjectId, children,
  onOpenTask, onToggleComplete, onUpdateTask, onDeleteTask, onDuplicateTask, onToggleTag,
  onMoveToProject, onPromoteSubtask, onDemoteToSubtask, allTasks = [],
  onSetRecurrence, sections = [], onSetTaskSection,
}: TaskContextMenuProps) {
  const isDone = task.status === 'done';
  const isSubtask = !!task.parentId;
  // Delete is confirmed through the shared dialog — never instant (audit H-03).
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const otherProjects = projects
    ? Object.values(projects).filter(p => p.id !== currentProjectId)
    : [];
  const topLevelTasks = allTasks.filter(t => !t.parentId && t.id !== task.id);

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="z-[9999] min-w-[210px]">
        <ContextMenuItem onSelect={() => onOpenTask(task.id)}>
          <Eye className="size-[15px]" />
          Open task
          <ContextMenuShortcut>Enter</ContextMenuShortcut>
        </ContextMenuItem>

        <ContextMenuItem onSelect={() => onToggleComplete(task.id)}>
          {isDone
            ? <><Square className="size-[15px]" /> Reopen task</>
            : <><CheckSquare className="size-[15px]" /> Mark complete</>
          }
          <ContextMenuShortcut>Space</ContextMenuShortcut>
        </ContextMenuItem>

        <ContextMenuSeparator />

        {/* Status submenu */}
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <Play className="size-[15px]" />
            Change status
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="min-w-[160px]">
            {STATUS_ORDER.map(s => {
              const meta = STATUS_META[s];
              return (
                <ContextMenuItem
                  key={s}
                  onSelect={() => onUpdateTask(task.id, { status: s as TaskStatus, progress: s === 'done' ? 100 : s === 'backlog' || task.status === 'done' ? 0 : task.progress })}
                  disabled={task.status === s}
                >
                  <span className={cn('mr-1 size-2 rounded-sm', STATUS_DOT_CLASSES[s as TaskStatus])} />
                  {meta.label}
                  {task.status === s && <span className={CHECK_MARK_CLASSES}>✓</span>}
                </ContextMenuItem>
              );
            })}
          </ContextMenuSubContent>
        </ContextMenuSub>

        {/* Priority submenu */}
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <Flag className="size-[15px]" />
            Set priority
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="min-w-[140px]">
            {Object.entries(PRIORITY_META).map(([key, meta]) => (
              <ContextMenuItem
                key={key}
                onSelect={() => onUpdateTask(task.id, { priority: key as TaskPriority })}
                disabled={task.priority === key}
              >
                <span className={cn('mr-1 size-2 rounded-sm', PRIORITY_DOT_CLASSES[key as TaskPriority])} />
                {meta.label}
                {task.priority === key && <span className={CHECK_MARK_CLASSES}>✓</span>}
              </ContextMenuItem>
            ))}
          </ContextMenuSubContent>
        </ContextMenuSub>

        {/* Tags submenu */}
        {onToggleTag && tags.length > 0 && (
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <TagIcon className="size-[15px]" />
              Toggle tag
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="min-w-[160px]">
              {tags.map(tag => {
                const isActive = (task.tags || []).includes(tag.id);
                return (
                  <ContextMenuCheckboxItem
                    key={tag.id}
                    checked={isActive}
                    onCheckedChange={() => onToggleTag(task.id, tag.id)}
                  >
                    <span style={dataColorStyle(tag.color)} className="mr-1 size-2 rounded-sm bg-(--data-color)" />
                    {tag.name}
                  </ContextMenuCheckboxItem>
                );
              })}
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}

        <ContextMenuSeparator />

        {/* #31: Set recurrence */}
        {onSetRecurrence && (
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <Repeat className="size-[15px]" />
              Set recurrence
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="min-w-[160px]">
              <ContextMenuItem onSelect={() => onSetRecurrence(task.id, undefined)} disabled={!task.recurrence}>
                <span className="mr-1 size-2 rounded-sm bg-muted-foreground" />
                None
                {!task.recurrence && <span className={CHECK_MARK_CLASSES}>✓</span>}
              </ContextMenuItem>
              {(['daily', 'weekly', 'monthly'] as const).map(freq => (
                <ContextMenuItem key={freq} onSelect={() => onSetRecurrence(task.id, freq)} disabled={task.recurrence === freq}>
                  <span className="mr-1 size-2 rounded-sm bg-teal" />
                  {freq.charAt(0).toUpperCase() + freq.slice(1)}
                  {task.recurrence === freq && <span className={CHECK_MARK_CLASSES}>✓</span>}
                </ContextMenuItem>
              ))}
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}

        {/* #35: Move to section */}
        {onSetTaskSection && sections.length > 0 && (
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <LayoutList className="size-[15px]" />
              Move to section
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="max-h-[240px] min-w-[180px] overflow-y-auto">
              <ContextMenuItem onSelect={() => onSetTaskSection(task.id, null)} disabled={!task.sectionId}>
                <span className="mr-1 size-2 rounded-sm bg-muted-foreground" />
                No section
                {!task.sectionId && <span className={CHECK_MARK_CLASSES}>✓</span>}
              </ContextMenuItem>
              {sections.map(s => (
                <ContextMenuItem key={s.id} onSelect={() => onSetTaskSection(task.id, s.id)} disabled={task.sectionId === s.id}>
                  <span className="mr-1 size-2 rounded-sm bg-primary" />
                  {s.name}
                  {task.sectionId === s.id && <span className={CHECK_MARK_CLASSES}>✓</span>}
                </ContextMenuItem>
              ))}
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}

        <ContextMenuSeparator />

        {/* #33: Promote / Demote */}
        {isSubtask && onPromoteSubtask && (
          <ContextMenuItem onSelect={() => onPromoteSubtask(task.id)}>
            <ArrowUpCircle className="size-[15px]" />
            Promote to top-level
          </ContextMenuItem>
        )}
        {!isSubtask && onDemoteToSubtask && topLevelTasks.length > 0 && (
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <ArrowDownCircle className="size-[15px]" />
              Convert to subtask
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="max-h-[240px] min-w-[200px] overflow-y-auto">
              {topLevelTasks.map(t => (
                <ContextMenuItem key={t.id} onSelect={() => onDemoteToSubtask(task.id, t.id)}>
                  <ArrowRightToLine className="mr-1 size-3.5" />
                  <span className="truncate">{t.name}</span>
                </ContextMenuItem>
              ))}
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}

        {/* #32: Move to project */}
        {onMoveToProject && otherProjects.length > 0 && (
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <FolderInput className="size-[15px]" />
              Move to project
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="min-w-[180px]">
              {otherProjects.map(p => (
                <ContextMenuItem key={p.id} onSelect={() => onMoveToProject(task.id, p.id)}>
                  <span style={dataColorStyle(p.color)} className="mr-1.5 size-2.5 shrink-0 rounded-[3px] bg-(--data-color)" />
                  {p.name}
                </ContextMenuItem>
              ))}
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}

        <ContextMenuSeparator />

        {onDuplicateTask && (
          <ContextMenuItem onSelect={() => onDuplicateTask(task.id)}>
            <Copy className="size-[15px]" />
            Duplicate task
            <ContextMenuShortcut>⌘D</ContextMenuShortcut>
          </ContextMenuItem>
        )}

        <ContextMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
          <Trash2 className="size-[15px]" />
          Delete task
          <ContextMenuShortcut>Del</ContextMenuShortcut>
        </ContextMenuItem>
      </ContextMenuContent>
      <ConfirmDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        count={1}
        title={`Delete “${task.name}”?`}
        onConfirm={() => onDeleteTask(task.id)}
      />
    </ContextMenu>
  );
}
