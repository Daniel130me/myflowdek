import { z } from 'zod';
import { TASK_NAME_MAX_LENGTH, TASK_NAME_MIN_LENGTH, TASK_DESCRIPTION_MAX_LENGTH, TASK_STATUSES, TASK_PRIORITIES } from './constants';

/**
 * Task dates come from HTML date inputs as `YYYY-MM-DD`, while API clients
 * may send a complete ISO timestamp. Normalize date-only values to UTC
 * midnight so the service can persist one consistent DateTime representation.
 */
const taskDate = z.union([
  z.iso.datetime(),
  z.iso.date().transform((date) => `${date}T00:00:00.000Z`),
]);

const optionalDate = taskDate.optional().nullable();

export const createTaskSchema = z.object({
  name: z.string().trim().min(TASK_NAME_MIN_LENGTH, 'Task name is required').max(TASK_NAME_MAX_LENGTH),
  description: z.string().trim().max(TASK_DESCRIPTION_MAX_LENGTH).optional().nullable(),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  startDate: optionalDate,
  dueDate: optionalDate,
  duration: z.number().int().nonnegative().optional(),
  parentId: z.string().optional().nullable(),
  assigneeId: z.string().optional().nullable(),
  sectionId: z.string().optional().nullable(),
  recurrence: z.enum(['daily', 'weekly', 'monthly']).nullable().optional(),
  isMilestone: z.boolean().optional(),
  progress: z.number().min(0).max(100).optional(),
});

export const updateTaskSchema = z.object({
  name: z.string().trim().min(TASK_NAME_MIN_LENGTH).max(TASK_NAME_MAX_LENGTH).optional(),
  description: z.string().trim().max(TASK_DESCRIPTION_MAX_LENGTH).optional().nullable(),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  startDate: optionalDate,
  dueDate: optionalDate,
  duration: z.number().int().nonnegative().optional(),
  progress: z.number().min(0).max(100).optional(),
  assigneeId: z.string().optional().nullable(),
  parentId: z.string().optional().nullable(),
  sectionId: z.string().optional().nullable(),
  /** Sort order for manual task ordering within a project. */
  sortOrder: z.number().int().optional(),
  /** Recurrence pattern: 'daily' | 'weekly' | 'monthly' | null. When set,
   *  a background job creates the next occurrence after completion. Pass
   *  null to clear the recurrence. */
  recurrence: z.enum(['daily', 'weekly', 'monthly']).nullable().optional(),
  /** Sheet formatting fields (audit H-04). `color` accepts any #RRGGBB
   *  swatch (the UI palette is client-side); null clears the colour tag.
   *  `level` is the indent depth clamped to the UI's 0-4 range. */
  bold: z.boolean().optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'color must be a #RRGGBB hex value').nullable().optional(),
  level: z.number().int().min(0).max(4).optional(),
  isMilestone: z.boolean().optional(),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
