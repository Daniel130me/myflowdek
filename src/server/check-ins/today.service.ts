import { db } from '@/server/db/client';
import { addDateOnlyDays } from '@/shared/utils/date-only';
import { todayIn } from '@/shared/time/time-zone';
import { getCheckIn } from './check-in.service';

/**
 * The "needs you" home: everything that wants the signed-in person today, in
 * one request — instead of a wall of charts they have to read.
 *
 *  - waiting on you: approvals they must answer
 *  - blocked: teammates who said they are stuck (projects they manage)
 *  - slipping: overdue work in projects they manage
 *  - your day: their own check-in, and their tasks due today or overdue
 *  - pulse: per managed project, today's check-ins and who has not answered
 *
 * "Today" and "overdue" use the person's own time zone. A fixed handful of
 * queries regardless of team size; every list is capped.
 */

const LIST_LIMIT = 20;
/** A "blocked" answer stays visible for a week unless someone answers again. */
const BLOCKED_LOOKBACK_DAYS = 7;
const MANAGER_ROLES = ['OWNER', 'ADMIN'] as const;

function day(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}
function toDateOnly(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

export async function getToday(userId: string) {
  const viewer = await db.user.findUnique({ where: { id: userId }, select: { timezone: true } });
  const today = todayIn(viewer?.timezone);
  const todayValue = day(today);

  const [approvals, managed, checkIn, myDue] = await Promise.all([
    db.approvalRequest.findMany({
      where: { approverId: userId, status: 'PENDING' },
      orderBy: { requestedAt: 'asc' },
      take: LIST_LIMIT,
      select: {
        id: true, comment: true, requestedAt: true, projectId: true, taskId: true,
        task: { select: { name: true } },
        project: { select: { name: true } },
        requester: { select: { id: true, name: true } },
      },
    }),
    db.projectMember.findMany({
      where: { userId, role: { in: [...MANAGER_ROLES] }, project: { isArchived: false } },
      select: { projectId: true, project: { select: { name: true } } },
    }),
    getCheckIn(userId),
    db.task.findMany({
      where: { assigneeId: userId, status: { not: 'done' }, dueDate: { lte: todayValue }, project: { isArchived: false } },
      orderBy: { dueDate: 'asc' },
      take: LIST_LIMIT,
      select: { id: true, name: true, dueDate: true, projectId: true, project: { select: { name: true } } },
    }),
  ]);

  const managedIds = managed.map((m) => m.projectId);
  const managedNames = new Map(managed.map((m) => [m.projectId, m.project.name]));

  const [recentCheckIns, slipping, openAssignees] = managedIds.length === 0
    ? [[], [], []] as const
    : await Promise.all([
      db.checkIn.findMany({
        where: { date: { gte: day(addDateOnlyDays(today, -BLOCKED_LOOKBACK_DAYS)) }, task: { projectId: { in: managedIds } } },
        orderBy: { createdAt: 'desc' },
        select: {
          taskId: true, userId: true, status: true, note: true, date: true, createdAt: true,
          user: { select: { name: true } },
          task: { select: { name: true, status: true, projectId: true } },
        },
      }),
      db.task.findMany({
        where: {
          projectId: { in: managedIds }, status: { not: 'done' }, dueDate: { lt: todayValue },
          // Their own overdue work is already in "your day".
          NOT: { assigneeId: userId },
        },
        orderBy: { dueDate: 'asc' },
        take: LIST_LIMIT,
        select: { id: true, name: true, dueDate: true, projectId: true, assignee: { select: { id: true, name: true } } },
      }),
      db.task.groupBy({
        by: ['projectId', 'assigneeId'],
        where: { projectId: { in: managedIds }, status: { not: 'done' }, assigneeId: { not: null } },
      }),
    ]);

  // Latest answer per task decides whether it is still blocked.
  const latestByTask = new Map<string, (typeof recentCheckIns)[number]>();
  for (const row of recentCheckIns) if (!latestByTask.has(row.taskId)) latestByTask.set(row.taskId, row);
  const blocked = [...latestByTask.values()]
    .filter((row) => row.status === 'blocked' && row.task.status !== 'done' && row.userId !== userId)
    .slice(0, LIST_LIMIT)
    .map((row) => ({
      taskId: row.taskId, taskName: row.task.name, projectId: row.task.projectId,
      projectName: managedNames.get(row.task.projectId) ?? '',
      who: row.user.name ?? 'A teammate', note: row.note, since: toDateOnly(row.date),
    }));

  // Pulse: today's answers per project, and who has open work but no answer yet.
  const pulse = managedIds.map((projectId) => {
    const todays = recentCheckIns.filter((r) => r.task.projectId === projectId && toDateOnly(r.date) === today);
    const answeredBy = new Set(todays.map((r) => r.userId));
    const expected = openAssignees.filter((r) => r.projectId === projectId).map((r) => r.assigneeId as string);
    return {
      projectId,
      projectName: managedNames.get(projectId) ?? '',
      onTrack: todays.filter((r) => r.status === 'on_track').length,
      blocked: todays.filter((r) => r.status === 'blocked').length,
      done: todays.filter((r) => r.status === 'done').length,
      notYetAnswered: [...new Set(expected)].filter((id) => !answeredBy.has(id)).length,
      people: new Set(expected).size,
    };
  }).filter((p) => p.people > 0 || p.onTrack + p.blocked + p.done > 0);

  return {
    today,
    waitingOnYou: approvals.map((a) => ({
      id: a.id, taskId: a.taskId, taskName: a.task.name, projectId: a.projectId, projectName: a.project.name,
      requester: a.requester?.name ?? 'A teammate', note: a.comment, requestedAt: a.requestedAt.toISOString(),
    })),
    blocked,
    slipping: slipping.map((t) => ({
      id: t.id, name: t.name, projectId: t.projectId, projectName: managedNames.get(t.projectId) ?? '',
      dueDate: toDateOnly(t.dueDate), assignee: t.assignee?.name ?? null,
    })),
    checkIn,
    yourDue: myDue.map((t) => ({
      id: t.id, name: t.name, projectId: t.projectId, projectName: t.project.name,
      dueDate: toDateOnly(t.dueDate), overdue: toDateOnly(t.dueDate)! < today,
    })),
    pulse,
  };
}

export type TodaySummary = Awaited<ReturnType<typeof getToday>>;
