import { z } from 'zod';
import { db } from '@/server/db/client';
import { AuthError } from '@/server/auth/authorization';
import { updateTask } from '@/server/tasks/task.service';
import { createNotification } from '@/server/notifications/notification.service';
import { NOTIFICATION_TYPES } from '@/server/notifications/constants';
import { sendPushToUser } from '@/server/nudges/push.service';
import { routes } from '@/shared/navigation/routes';
import { todayIn } from '@/shared/time/time-zone';

/**
 * Daily check-ins: each person says, in a few taps, how their open tasks are
 * going — on track, blocked, or done. "Done" finishes the task; "blocked"
 * tells the project's managers straight away. Nobody has to chase anyone.
 */

export const CHECK_IN_STATUSES = ['on_track', 'blocked', 'done'] as const;
export type CheckInStatus = (typeof CHECK_IN_STATUSES)[number];

/** Keeps a check-in to about ten seconds: the most pressing tasks only. */
export const MAX_TASKS_PER_CHECK_IN = 5;
const MAX_NOTE_LENGTH = 500;
/** Lock-screen friendly. */
const MAX_TASK_NAME_IN_NOTICE = 60;
/** Roles told when someone is blocked. */
const MANAGER_ROLES = ['OWNER', 'ADMIN'] as const;

export const checkInAnswersSchema = z.object({
  answers: z
    .array(z.object({
      taskId: z.string().min(1).max(64),
      status: z.enum(CHECK_IN_STATUSES),
      note: z.string().trim().max(MAX_NOTE_LENGTH).optional(),
    }))
    .min(1)
    .max(MAX_TASKS_PER_CHECK_IN * 4), // generous: a page may list a few more than the nudge
});
export type CheckInAnswers = z.infer<typeof checkInAnswersSchema>['answers'];

/** A YYYY-MM-DD day as the DATE value Prisma stores. */
function dayValue(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

function shorten(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

const openTaskSelect = {
  id: true,
  name: true,
  dueDate: true,
  status: true,
  projectId: true,
  project: { select: { name: true } },
} as const;

/**
 * The tasks a check-in asks about: open tasks assigned to the person in
 * active projects, soonest deadline first (undated last), at most `limit`.
 */
export function openTasksForCheckIn(userId: string, limit: number = MAX_TASKS_PER_CHECK_IN) {
  return db.task.findMany({
    where: { assigneeId: userId, status: { not: 'done' }, project: { isArchived: false } },
    orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
    take: limit,
    select: openTaskSelect,
  });
}

/** Today's answers by this person, keyed by task id. */
export async function answersForDay(userId: string, date: string) {
  const rows = await db.checkIn.findMany({
    where: { userId, date: dayValue(date) },
    select: { taskId: true, status: true, note: true },
  });
  return new Map(rows.map((row) => [row.taskId, row]));
}

/** The person's own calendar day right now (their time zone). */
export async function todayForUser(userId: string): Promise<string> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { timezone: true } });
  return todayIn(user?.timezone);
}

/** The person's check-in for their own today: tasks plus anything already answered. */
export async function getCheckIn(userId: string) {
  const date = await todayForUser(userId);
  const [tasks, answered] = await Promise.all([openTasksForCheckIn(userId), answersForDay(userId, date)]);
  return {
    date,
    tasks: tasks.map((task) => ({
      id: task.id,
      name: task.name,
      projectId: task.projectId,
      projectName: task.project.name,
      dueDate: task.dueDate ? task.dueDate.toISOString().slice(0, 10) : null,
      answer: answered.get(task.id) ?? null,
    })),
  };
}

/**
 * Save answers for one person and one of their days.
 *
 * Only tasks assigned to that person can be answered (an attacker cannot
 * check in on someone else's work even with a valid token for themselves).
 * Answering twice on the same day replaces the earlier answer.
 */
export async function recordCheckIn(userId: string, date: string, answers: CheckInAnswers) {
  // De-duplicate: the last answer for a task in one request wins.
  const byTask = new Map(answers.map((answer) => [answer.taskId, answer]));
  const tasks = await db.task.findMany({
    where: { id: { in: [...byTask.keys()] }, assigneeId: userId },
    select: { id: true, name: true, status: true, projectId: true },
  });
  if (tasks.length === 0) throw new AuthError('None of these tasks are assigned to you', 403);

  const day = dayValue(date);
  await db.$transaction(tasks.map((task) => {
    const answer = byTask.get(task.id)!;
    const note = answer.note || null;
    return db.checkIn.upsert({
      where: { userId_taskId_date: { userId, taskId: task.id, date: day } },
      create: { userId, taskId: task.id, date: day, status: answer.status, note },
      update: { status: answer.status, note },
    });
  }));

  // Side effects after the answers are safely stored.
  const finished = tasks.filter((task) => byTask.get(task.id)!.status === 'done' && task.status !== 'done');
  const blocked = tasks.filter((task) => byTask.get(task.id)!.status === 'blocked');
  // Through the normal task update so automations, activity and recurrence run as usual.
  await Promise.all(finished.map((task) => updateTask(task.id, { status: 'done', progress: 100 }, userId)));
  if (blocked.length > 0) {
    void notifyManagersOfBlockers(userId, blocked.map((task) => ({ ...task, note: byTask.get(task.id)!.note ?? null })));
  }

  return { saved: tasks.length, finished: finished.length, blocked: blocked.length };
}

/** "Ada is blocked on 'Homepage copy': waiting for brand guide." — to each project's owners and admins. */
async function notifyManagersOfBlockers(
  userId: string,
  blocked: Array<{ id: string; name: string; projectId: string; note: string | null }>,
): Promise<void> {
  try {
    const [person, managers] = await Promise.all([
      db.user.findUnique({ where: { id: userId }, select: { name: true, email: true } }),
      db.projectMember.findMany({
        where: { projectId: { in: [...new Set(blocked.map((t) => t.projectId))] }, role: { in: [...MANAGER_ROLES] }, userId: { not: userId } },
        select: { projectId: true, userId: true },
      }),
    ]);
    const who = person?.name ?? person?.email ?? 'A teammate';

    await Promise.all(blocked.flatMap((task) => {
      const message = `${who} is blocked on "${shorten(task.name, MAX_TASK_NAME_IN_NOTICE)}"${task.note ? `: ${shorten(task.note, MAX_TASK_NAME_IN_NOTICE)}` : '.'}`;
      return managers
        .filter((m) => m.projectId === task.projectId)
        .flatMap((m) => [
          createNotification(m.userId, NOTIFICATION_TYPES.BLOCKED, message, { actorId: userId, projectId: task.projectId, taskId: task.id }),
          sendPushToUser(m.userId, { title: 'Someone is blocked', body: message, url: routes.task(task.projectId, task.id), tag: `blocked-${task.id}` }),
        ]);
    }));
  } catch (error) {
    console.error('[check-ins] blocker notice failed', (error as Error).message);
  }
}

/** YYYY-MM-DD shape check for days carried in tokens. */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Body of POST /api/check-ins/act — answers, or one tap on "All on track". */
export const tokenCheckInSchema = z.union([
  z.object({ token: z.string().min(1).max(2048), allOnTrack: z.literal(true) }),
  z.object({ token: z.string().min(1).max(2048) }).merge(checkInAnswersSchema),
]);

/** Answers from a push button or the one-tap page; the signed token says who and which day. */
export async function recordCheckInWithToken(
  payload: { kind: string; id: string; userId: string } | null,
  body: z.infer<typeof tokenCheckInSchema>,
) {
  if (!payload || payload.kind !== 'checkin' || !DATE_ONLY.test(payload.id)) {
    throw new AuthError('This link has expired or is not valid. Open Swifter Manager to check in there.', 401);
  }
  const answers: CheckInAnswers = 'allOnTrack' in body
    ? (await openTasksForCheckIn(payload.userId)).map((task) => ({ taskId: task.id, status: 'on_track' as const }))
    : body.answers;
  if (answers.length === 0) return { saved: 0, finished: 0, blocked: 0 };
  return recordCheckIn(payload.userId, payload.id, answers);
}

/** What the one-tap page shows for a token, or null when the token is not usable. */
export async function loadTokenCheckIn(payload: { kind: string; id: string; userId: string } | null) {
  if (!payload || payload.kind !== 'checkin' || !DATE_ONLY.test(payload.id)) return null;
  const [person, tasks, answered] = await Promise.all([
    db.user.findUnique({ where: { id: payload.userId }, select: { name: true } }),
    openTasksForCheckIn(payload.userId),
    answersForDay(payload.userId, payload.id),
  ]);
  if (!person) return null;
  return {
    date: payload.id,
    name: person.name,
    tasks: tasks.map((task) => ({
      id: task.id,
      name: task.name,
      projectName: task.project.name,
      dueDate: task.dueDate ? task.dueDate.toISOString().slice(0, 10) : null,
      answer: answered.get(task.id) ?? null,
    })),
  };
}
