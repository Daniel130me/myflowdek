import { Prisma } from '@prisma/client';
import { db } from '@/server/db/client';
import { APP_BASE_URL, EMAIL_BRAND_COLOR } from '@/server/email/constants';
import { escapeHtml } from '@/server/email/escape-html';
import { sendEmail } from '@/server/email/service';
import { withUnsubscribe } from '@/server/email/email-preferences';
import { createNudgeToken } from '@/server/nudges/action-token';
import { sendPushToUser } from '@/server/nudges/push.service';
import { routes } from '@/shared/navigation/routes';
import { isWeekend, localMoment } from './local-time';
import { openTasksForCheckIn } from './check-in.service';

/**
 * Sends each person's morning check-in once per working day, at 9am in
 * THEIR time zone — a team spread from Lagos to Tokyo to New York each gets
 * it at the start of their own day.
 *
 * Safe to run as often as you like, from any number of servers: claiming a
 * CheckInRound row (unique per person per day) is what decides who sends,
 * so nobody is nudged twice.
 */

/** Local hour the check-in goes out. */
const CHECK_IN_HOUR = 9;
/**
 * Until when a late run may still send today's check-in (exclusive). If the
 * server was asleep at 9am, people still get it in the morning — never in
 * the afternoon, when it would be noise.
 */
const CHECK_IN_LAST_HOUR = 12;
/** Push action ids, shared with public/sw.js. */
export const CHECK_IN_PUSH_ACTIONS = { allOnTrack: 'all_on_track', answer: 'answer' } as const;

const UNIQUE_VIOLATION = 'P2002';

interface DispatchResult { considered: number; sent: number }

/** Run one pass. Returns how many people were looked at and nudged. */
export async function dispatchDueCheckIns(now: Date = new Date()): Promise<DispatchResult> {
  // Only people who have something open to check in on.
  const assignees = await db.task.groupBy({
    by: ['assigneeId'],
    where: { assigneeId: { not: null }, status: { not: 'done' }, project: { isArchived: false } },
  });
  const ids = assignees.map((row) => row.assigneeId).filter((id): id is string => Boolean(id));
  if (ids.length === 0) return { considered: 0, sent: 0 };

  const people = await db.user.findMany({
    where: { id: { in: ids }, checkInsEnabled: true, deletedAt: null, onboardedAt: { not: null } },
    select: { id: true, name: true, email: true, timezone: true, _count: { select: { pushSubscriptions: true } } },
  });

  let sent = 0;
  for (const person of people) {
    const moment = localMoment(person.timezone, now);
    if (isWeekend(moment) || moment.hour < CHECK_IN_HOUR || moment.hour >= CHECK_IN_LAST_HOUR) continue;

    // The claim: only the run that creates today's row sends.
    try {
      await db.checkInRound.create({ data: { userId: person.id, date: new Date(`${moment.date}T00:00:00.000Z`) } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION) continue;
      throw error;
    }

    try {
      await sendCheckInNudge(person, moment.date);
      sent++;
    } catch (error) {
      // One person's failed delivery must not stop everyone else's.
      console.error('[check-ins] nudge failed', (error as Error).message);
    }
  }
  return { considered: people.length, sent };
}

async function sendCheckInNudge(
  person: { id: string; name: string | null; email: string; _count: { pushSubscriptions: number } },
  date: string,
): Promise<void> {
  const tasks = await openTasksForCheckIn(person.id);
  if (tasks.length === 0) return;

  const token = createNudgeToken({ kind: 'checkin', id: date, userId: person.id });
  const path = routes.checkIn(token);
  const names = tasks.map((task) => task.name);
  const summary = names.length === 1 ? `"${names[0]}"` : `${names.length} tasks: ${names.slice(0, 2).join(', ')}${names.length > 2 ? '…' : ''}`;

  if (person._count.pushSubscriptions > 0) {
    await sendPushToUser(person.id, {
      title: 'Morning check-in',
      body: `How is it going? ${summary}`,
      url: path,
      tag: `check-in-${date}`,
      nudge: {
        token,
        actions: [
          { action: CHECK_IN_PUSH_ACTIONS.allOnTrack, title: 'All on track' },
          { action: CHECK_IN_PUSH_ACTIONS.answer, title: 'Answer' },
        ],
      },
    });
    return;
  }

  // No device with notifications on: email instead (never both — one nudge a day).
  const link = `${APP_BASE_URL}${path}`;
  const list = tasks.map((task) => `<li>${escapeHtml(task.name)} <span style="color:#6B7280;">· ${escapeHtml(task.project.name)}</span></li>`).join('');
  await sendEmail(withUnsubscribe({
    to: person.email,
    subject: 'Your morning check-in',
    text: `Good morning${person.name ? ` ${person.name}` : ''}. How are these going?\n\n${names.map((n) => `- ${n}`).join('\n')}\n\nAnswer in a few taps (on track, blocked or done):\n${link}`,
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
        <h2 style="color: ${EMAIL_BRAND_COLOR};">Good morning${person.name ? `, ${escapeHtml(person.name)}` : ''}</h2>
        <p>How are these going?</p>
        <ul>${list}</ul>
        <p style="margin: 24px 0;">
          <a href="${link}" style="background: ${EMAIL_BRAND_COLOR}; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; display: inline-block;">Check in</a>
        </p>
        <p style="color: #6B7280; font-size: 13px;">On track, blocked or done — a few taps, no sign-in.</p>
      </div>
    `,
  }, person.id, 'checkIns'));
}
