'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { PRIORITY_META, STATUS_META } from '@/features/core/model/constants';
import type { Task } from '@/features/core/model/types';
import { formatDateOnlyWithYear, localDateString } from '@/shared/utils/date-only';

/** Hours in a working day, matching the sheet's duration toggle. */
const HOURS_PER_DAY = 8;

export interface PrintColumn {
  key: string;
  label: string;
  type: string;
}

/**
 * Print-only copy of the sheet.
 *
 * The on-screen sheet is made of inputs, selects and date pickers, which
 * print as boxes with clipped text. This renders the same rows and columns
 * as plain text in a real table, through a portal on <body>, and the
 * `[data-print-portal]` rules in globals.css hide everything else when
 * printing: app chrome, toolbars and the interactive sheet.
 */
export function SheetPrintView({ projectName, tasks, columns, memberName, durationUnit }: {
  projectName: string;
  tasks: readonly Task[];
  columns: readonly PrintColumn[];
  memberName: (memberId: string) => string;
  durationUnit: 'days' | 'hours';
}) {
  // Portals need document, which only exists after mount.
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  const cellText = (task: Task, column: PrintColumn): string => {
    switch (column.type) {
      case 'text': return `${task.milestone ? '◆ ' : ''}${task.name}`;
      case 'select-assignee': return task.assignee ? memberName(task.assignee) : 'Unassigned';
      case 'date': return formatDateOnlyWithYear(column.key === 'dueDate' ? task.dueDate : task.start) || '—';
      case 'duration': return durationUnit === 'hours' ? `${task.duration * HOURS_PER_DAY} h` : `${task.duration} d`;
      case 'progress': return `${task.progress}%`;
      case 'select-priority': return PRIORITY_META[task.priority]?.label ?? task.priority;
      case 'select-status': return STATUS_META[task.status]?.label ?? task.status;
      default: return task.customFields?.[column.key] ?? '';
    }
  };

  return createPortal(
    <div data-print-portal className="sheet-print">
      <header className="sheet-print__header">
        <h1>{projectName}</h1>
        <p>Task sheet · {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'} · Printed {formatDateOnlyWithYear(localDateString())}</p>
      </header>
      <table>
        <thead>
          <tr>
            <th className="sheet-print__num">#</th>
            {columns.map((column) => <th key={column.key}>{column.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {tasks.map((task, index) => (
            <tr key={task.id}>
              <td className="sheet-print__num">{index + 1}</td>
              {columns.map((column) => (
                <td key={column.key} className={column.type === 'text' ? `sheet-print__name sheet-print__level-${Math.min(task.level ?? 0, 3)}` : undefined}>
                  {cellText(task, column)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>,
    document.body,
  );
}
