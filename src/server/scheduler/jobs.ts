import { Prisma } from '@prisma/client';
import { db } from '@/server/db/client';
import { dispatchDueCheckIns } from '@/server/check-ins/dispatch';
import { processRecurringTasks } from '@/server/tasks/recurrence.service';
import { processDueDateAutomations } from '@/server/automations/execution-engine';

/**
 * The background jobs the app runs for itself, on the server it already has.
 * No external cron service, scheduled job or shared secret is needed, so
 * this costs nothing extra on any host.
 *
 *  - morning check-ins: every tick; each person is claimed once per local day
 *  - recurring tasks:   at most hourly; the job itself is idempotent (row
 *                       locks + "has a successor" check), so extra runs are harmless
 *  - due-date automations: once per UTC day, claimed in ScheduledJobRun,
 *                       because each run fires rules for "due in N days"
 *
 * Several servers (Northflank + Render) may run this at once; the database
 * claims make sure nothing happens twice.
 */

const RECURRENCE_INTERVAL_MS = 60 * 60 * 1000;
const AUTOMATIONS_JOB = 'due-date-automations';
const UNIQUE_VIOLATION = 'P2002';

/** In-memory: when this server last ran recurrence (other servers keep their own). */
let lastRecurrenceRun = 0;

/** Claim a once-per-period run. True only for the one caller that should run it. */
export async function claimScheduledRun(job: string, slot: string): Promise<boolean> {
  try {
    await db.scheduledJobRun.create({ data: { job, slot } });
    return true;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION) return false;
    throw error;
  }
}

/** Run whatever is due. Each job is isolated: one failing never stops the others. */
export async function runScheduledJobs(now: Date = new Date()): Promise<Record<string, number | string>> {
  const results: Record<string, number | string> = {};

  const run = async (name: string, job: () => Promise<number>) => {
    try {
      results[name] = await job();
    } catch (error) {
      results[name] = 'failed';
      console.error(`[scheduler] ${name} failed`, (error as Error).message);
    }
  };

  await run('checkIns', async () => (await dispatchDueCheckIns(now)).sent);

  if (now.getTime() - lastRecurrenceRun >= RECURRENCE_INTERVAL_MS) {
    lastRecurrenceRun = now.getTime();
    await run('recurrence', processRecurringTasks);
  }

  // Automations read "today" as the UTC day, so the claim uses the same day.
  const utcDay = now.toISOString().slice(0, 10);
  await run('automations', async () => {
    if (!(await claimScheduledRun(AUTOMATIONS_JOB, utcDay))) return 0;
    try {
      return await processDueDateAutomations();
    } catch (error) {
      // Give the day back so the next tick retries instead of skipping it.
      await db.scheduledJobRun.delete({ where: { job_slot: { job: AUTOMATIONS_JOB, slot: utcDay } } }).catch(() => undefined);
      throw error;
    }
  });

  return results;
}
