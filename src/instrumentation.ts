/**
 * Next.js calls register() once when the server starts.
 *
 * NON-STANDARD (flagged on purpose): a small in-process timer runs the app's
 * background jobs (morning check-ins, recurring tasks, due-date automations;
 * see src/server/scheduler/jobs.ts). The app runs as a long-running Node
 * server (`next start` on Northflank / Render), so this needs no external
 * cron service, scheduled job or shared secret — and costs nothing extra.
 * Database claims make it safe with several servers or restarts.
 *
 * Turn it off with SCHEDULER=off (CHECK_INS_SCHEDULER=off is still honoured),
 * e.g. on a serverless host where timers do not survive between requests.
 * The /api/cron/* endpoints remain for hosts that prefer an external scheduler.
 */

/** Often enough that a 9am check-in arrives within minutes of 9am. */
const TICK_MS = 5 * 60 * 1000;
/** Let the server finish starting before the first run. */
const FIRST_TICK_DELAY_MS = 30 * 1000;

export async function register() {
  // Timers only belong in the long-running Node runtime, never in the edge
  // runtime, the build, or tests.
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NODE_ENV !== 'production') return;
  if (process.env.SCHEDULER === 'off' || process.env.CHECK_INS_SCHEDULER === 'off') return;

  const { runScheduledJobs } = await import('@/server/scheduler/jobs');

  let running = false;
  const tick = async () => {
    if (running) return; // a slow run never overlaps the next one
    running = true;
    try {
      const results = await runScheduledJobs();
      const worked = Object.entries(results).filter(([, value]) => value !== 0);
      if (worked.length > 0) console.log('[scheduler]', Object.fromEntries(worked));
    } catch (error) {
      console.error('[scheduler] run failed', (error as Error).message);
    } finally {
      running = false;
    }
  };

  setTimeout(() => {
    void tick();
    // unref: the timer must never keep a stopping server alive.
    setInterval(() => void tick(), TICK_MS).unref();
  }, FIRST_TICK_DELAY_MS).unref();
}

/**
 * Server errors Next.js catches itself (a page or route that throws) are
 * kept for the admin page and alert the team. Route handlers that return a
 * 500 through apiError/authErrorResponse record theirs there instead.
 * Only the path is kept: request.path can carry a query string with tokens.
 */
export async function onRequestError(error: unknown, request: { path: string }) {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { recordServerError } = await import('@/server/errors/error-report.service');
  await recordServerError(error, request.path);
}
