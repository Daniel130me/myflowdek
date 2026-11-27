'use client';

import React from 'react';
import { Plus, Check } from 'lucide-react';
import { STATUS_META, getDirectChildren, buildParentSummary, type Task } from '@/features/flowdeck/model';
import { STATUS_PILL_CLASSES } from '@/features/flowdeck/model/palette';
import { Avatar } from './Avatar';
import { cn } from '@/lib/utils';

interface SubtasksSectionProps {
  taskId: string;
  tasks: Task[];
  onOpenTask: (id: string) => void;
  onAddSubtask: (parentId: string) => void;
}

export function SubtasksSection({ taskId, tasks, onOpenTask, onAddSubtask }: SubtasksSectionProps) {
  const children = getDirectChildren(taskId, tasks);
  const summary = buildParentSummary(taskId, tasks);

  if (children.length === 0) return null;

  return (
    <div className="mb-4">
      {/* Section header */}
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-[11.5px] font-bold tracking-[0.8px] text-muted-foreground uppercase">
            Subtasks
          </span>
          <span className="text-xs text-ink-faint">
            {summary.done}/{summary.total}
          </span>
        </div>
        {/* Mini progress bar */}
        <div className="h-[7px] w-20 shrink-0 overflow-hidden rounded-full bg-line-soft">
          <div
            style={{ width: `${summary.avgProgress}%` }} // dynamic value from data
            className={cn(
              'h-full rounded-full transition-[width] duration-300',
              summary.avgProgress === 100 ? 'bg-green' : 'bg-primary',
            )}
          />
        </div>
      </div>

      {/* Child task rows */}
      <div className="overflow-hidden rounded-btn border border-border">
        {children.map((child, idx) => {
          const isDone = child.status === 'done';
          const sm = STATUS_META[child.status];
          return (
            <div
              key={child.id}
              className={cn('flex items-center gap-2.5 bg-card px-3 py-2.5', idx < children.length - 1 && 'border-b border-border')}
            >
              {/* Checkbox circle */}
              <div
                onClick={() => {}}
                className={cn(
                  'flex size-[18px] shrink-0 cursor-default items-center justify-center rounded-full',
                  isDone ? 'bg-green' : 'border-[1.5px] border-border bg-transparent',
                )}
              >
                {isDone && <Check size={11} className="text-white" strokeWidth={3} />}
              </div>

              {/* Task name (clickable) */}
              <span
                onClick={() => onOpenTask(child.id)}
                className={cn(
                  'min-w-0 flex-1 cursor-pointer truncate text-[13.5px] font-medium',
                  isDone ? 'text-ink-faint line-through' : 'text-foreground',
                )}
              >
                {child.name}
              </span>

              {/* Assignee avatar */}
              <Avatar id={child.assignee} size={18} />

              {/* Status pill (small) */}
              {sm && (
                <span className={cn(
                  'shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold',
                  STATUS_PILL_CLASSES[child.status as keyof typeof STATUS_PILL_CLASSES],
                )}>
                  {sm.label}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Add subtask button */}
      <button
        onClick={() => onAddSubtask(taskId)}
        className="mt-2 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-border bg-transparent py-2 text-xs font-semibold text-muted-foreground"
      >
        <Plus size={14} />
        Add subtask
      </button>
    </div>
  );
}
