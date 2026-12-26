import { addDateOnlyDays, differenceInDateOnlyDays } from '@/shared/utils/date-only';
import type { Task } from './types';

/** A task always occupies at least one calendar day. */
const MIN_TASK_DAYS = 1;

/** One template task placed on the calendar. */
export interface ScheduledTemplateTask {
  /** The template's own id for the task (only meaningful for dependency edges). */
  templateTaskId: string;
  name: string;
  priority: Task['priority'];
  milestone: boolean;
  /** Template ids of the tasks this one waits for. */
  deps: string[];
  /** YYYY-MM-DD */
  start: string;
  /** YYYY-MM-DD, inclusive last day. */
  dueDate: string;
  duration: number;
}

export interface TemplateSchedule {
  tasks: ScheduledTemplateTask[];
  /** YYYY-MM-DD, the latest due date — the project's end. */
  end: string;
}

/**
 * Place a template's tasks on the calendar, starting on `start`.
 *
 * Templates describe tasks as day offsets and durations from day 0. When
 * `finishBy` is given (and is not before `start`), the whole plan is
 * stretched or squeezed so the last task ends on that day — a team that
 * says "by the end of March" gets a plan that ends at the end of March,
 * not one fixed to the template's own length. Order and dependencies are
 * preserved because every offset is scaled by the same factor.
 *
 * Every task also gets a due date (its last day). Template tasks used to be
 * created without one, so nothing ever showed up as due.
 */
export function scheduleTemplateTasks(
  templateTasks: Task[],
  start: string,
  finishBy?: string | null,
): TemplateSchedule {
  const placed = templateTasks.map((task) => ({
    task,
    offset: Math.max(0, differenceInDateOnlyDays(task.start, start) || 0),
    duration: Math.max(MIN_TASK_DAYS, task.duration || MIN_TASK_DAYS),
  }));

  // Days the template naturally needs: from day 0 to the end of its last task.
  const naturalSpan = placed.reduce((max, p) => Math.max(max, p.offset + p.duration), MIN_TASK_DAYS);
  const requestedDays = finishBy ? differenceInDateOnlyDays(finishBy, start) + 1 : Number.NaN;
  const targetSpan = Number.isFinite(requestedDays) && requestedDays >= MIN_TASK_DAYS ? requestedDays : naturalSpan;
  const scale = targetSpan / naturalSpan;

  let end = start;
  const tasks = placed.map(({ task, offset, duration }) => {
    const scaledOffset = Math.min(Math.floor(offset * scale), targetSpan - MIN_TASK_DAYS);
    // Round the length, then keep the task inside the window.
    const scaledDuration = Math.max(
      MIN_TASK_DAYS,
      Math.min(Math.round(duration * scale), targetSpan - scaledOffset),
    );
    const taskStart = addDateOnlyDays(start, scaledOffset);
    const dueDate = addDateOnlyDays(taskStart, scaledDuration - 1);
    if (dueDate > end) end = dueDate;
    return {
      templateTaskId: task.id,
      name: task.name,
      priority: task.priority,
      milestone: task.milestone ?? false,
      deps: task.deps,
      start: taskStart,
      dueDate,
      duration: scaledDuration,
    };
  });

  return { tasks, end };
}
