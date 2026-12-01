import { db } from '@/server/db/client';
import { computeNextRecurrenceDate } from './recurrence-date';

/** Limit work per scheduler invocation; remaining eligible tasks are picked up on the next run. */
const MAX_RECURRENCES_PER_RUN = 100;
const RECURRENCE_PATTERNS = ['daily', 'weekly', 'monthly'];

/**
 * Generate one successor per completed recurring task. A source-row lock
 * serializes overlapping scheduler invocations; the successor and its tags
 * are committed together. Archived projects are excluded.
 */
export async function processRecurringTasks(): Promise<number> {
  const eligible = {
    recurrence: { in: RECURRENCE_PATTERNS },
    status: 'done',
    completedAt: { not: null },
    dueDate: { not: null },
    project: { isArchived: false },
    recurrenceChildren: { none: {} },
  };

  const candidates = await db.task.findMany({
    where: eligible,
    select: { id: true },
    orderBy: [{ completedAt: 'asc' }, { id: 'asc' }],
    take: MAX_RECURRENCES_PER_RUN,
  });

  let created = 0;
  for (const candidate of candidates) {
    const generated = await db.$transaction(async (tx) => {
      // Recheck eligibility after acquiring the lock; another worker may
      // already have created the successor, or the user may have reopened it.
      await tx.$queryRaw`SELECT "id" FROM "Task" WHERE "id" = ${candidate.id} FOR UPDATE`;
      const task = await tx.task.findFirst({
        where: { id: candidate.id, ...eligible },
        select: {
          id: true, name: true, description: true, projectId: true,
          assigneeId: true, priority: true, duration: true, dueDate: true,
          recurrence: true, parentId: true, sectionId: true, createdById: true,
          tags: { select: { tagId: true } },
        },
      });
      if (!task?.recurrence || !task.dueDate) return false;

      const assignee = task.assigneeId
        ? await tx.projectMember.findUnique({
          where: { projectId_userId: { projectId: task.projectId, userId: task.assigneeId } },
          select: { userId: true },
        })
        : null;
      const lastTask = await tx.task.findFirst({
        where: { projectId: task.projectId },
        orderBy: { sortOrder: 'desc' },
        select: { sortOrder: true },
      });
      await tx.task.create({
        data: {
          projectId: task.projectId,
          name: task.name,
          description: task.description,
          status: 'backlog',
          priority: task.priority,
          dueDate: computeNextRecurrenceDate(task.dueDate, task.recurrence),
          duration: task.duration,
          assigneeId: assignee?.userId ?? null,
          createdById: task.createdById,
          parentId: task.parentId,
          sectionId: task.sectionId,
          sortOrder: (lastTask?.sortOrder ?? -1) + 1,
          recurrenceSourceId: task.id,
          recurrence: task.recurrence,
          tags: { create: task.tags.map(({ tagId }) => ({ tagId })) },
        },
      });
      return true;
    });
    if (generated) created++;
  }

  if (created > 0) console.log(`[recurrence] created ${created} recurring task occurrences`);
  return created;
}
