/**
 * Next.js calls register() once when the server starts.
 *
 * NON-STANDARD (flagged on purpose): a small in-process timer runs the
 * morning check-in dispatcher every few minutes. The app is hosted as a
 * long-running Node server (Northflank / Render `next start`), and this
 * avoids having to configure an external cron job plus a shared secret for
 * the feature to work. It is safe with several servers or restarts because
 * the dispatcher claims each person's day in the database before sending.
 *
 * Turn it off with CHECK_INS_SCHEDULER=off (e.g. when using the
 * /api/cron/check-ins endpoint from an external scheduler instead, or on a
 * serverless host where timers do not survive between requests).
 */

/** Often enough that a 9am check-in arrives within minutes of 9am. */
const CHECK_IN_TICK_MS = 5 * 60 * 1000;
/** Let the server finish starting before the first run. */
const FIRST_TICK_DELAY_MS = 30 * 1000;

export async function register() {
  // Timers only belong in the long-running Node runtime, never in the edge
  // runtime, the build, or tests.
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NODE_ENV !== 'production') return;
  if (process.env.CHECK_INS_SCHEDULER === 'off') return;

  const { dispatchDueCheckIns } = await import('@/server/check-ins/dispatch');

  let running = false;
  const tick = async () => {
    if (running) return; // a slow run never overlaps the next one
    running = true;
    try {
      const { sent } = await dispatchDueCheckIns();
      if (sent > 0) console.log(`[check-ins] sent ${sent} morning check-in(s)`);
    } catch (error) {
      console.error('[check-ins] scheduled run failed', (error as Error).message);
    } finally {
      running = false;
    }
  };

  setTimeout(() => {
    void tick();
    // unref: the timer must never keep a stopping server alive.
    setInterval(() => void tick(), CHECK_IN_TICK_MS).unref();
  }, FIRST_TICK_DELAY_MS).unref();
}
