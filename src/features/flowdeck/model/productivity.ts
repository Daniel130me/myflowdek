import type { Task, Project } from './types';
import { addDateOnlyDays, toDateInputValue } from '@/shared/utils/date-only';

export const deadline = (task: Task) => toDateInputValue(task.dueDate);
export const isOverdue = (task: Task, today: string) => task.status !== 'done' && !!deadline(task) && deadline(task) < today;
export function blockedTasks(tasks: Task[]) {
  const byId = new Map(tasks.map(t => [t.id, t]));
  return tasks.filter(t => t.status !== 'done' && t.deps.some(id => byId.has(id) && byId.get(id)?.status !== 'done'));
}
export function projectHealth(project: Project, tasks: Task[], today: string) {
  if (project.isArchived) return { label: 'Archived', reason: 'Project is archived' };
  if (tasks.length && tasks.every(t => t.status === 'done')) return { label: 'Completed', reason: 'All tasks are completed' };
  const end = toDateInputValue(project.end);
  if (end && end < today) return { label: 'Off track', reason: 'Project end date has passed' };
  const overdue = tasks.filter(t => isOverdue(t, today)).length;
  const blocked = blockedTasks(tasks).length;
  if (overdue || blocked) return { label: 'At risk', reason: [overdue && `${overdue} overdue`, blocked && `${blocked} blocked`].filter(Boolean).join(' · ') };
  if (!end || !tasks.length) return { label: 'Not scheduled', reason: !end ? 'No project end date' : 'No tasks yet' };
  return { label: 'On track', reason: 'No overdue or blocked tasks' };
}
/** Estimate planned hours in the next seven calendar days using only overlapping weekdays. */
export function plannedHours(task: Task, today: string) {
  const start = toDateInputValue(task.start);
  if (!start || task.status === 'done' || task.duration < 1) return 0;
  const end = addDateOnlyDays(start, task.duration - 1);
  let days = 0;
  for (let i = 0; i < 7; i++) {
    const day = addDateOnlyDays(today, i);
    const weekday = new Date(day + 'T00:00:00Z').getUTCDay();
    if (weekday !== 0 && weekday !== 6 && day >= start && day <= end) days++;
  }
  return days * 6;
}
export function taskDateGroup(task: Task, today: string) {
  if (task.status === 'done') return 'Completed';
  const due = deadline(task);
  if (!due) return 'No due date';
  if (due < today) return 'Overdue';
  if (due === today) return 'Today';
  if (due <= addDateOnlyDays(today, 14)) return 'Upcoming';
  return 'Later';
}
