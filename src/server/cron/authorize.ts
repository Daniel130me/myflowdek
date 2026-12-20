import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';

/** Header the scheduler sends with the shared secret. */
export const CRON_SECRET_HEADER = 'x-cron-secret';

/** Constant-time string comparison (avoids leaking the secret via timing). */
function secretsMatch(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Shared guard for every /api/cron/* route.
 *
 * Returns a response to send back when the call must be refused, or `null`
 * when the job may run:
 *   - production without CRON_SECRET -> 503 (fail closed, never open)
 *   - wrong or missing header when a secret is set -> 401
 *   - non-production without a secret -> allowed, for local testing
 */
export function rejectUnauthorizedCron(request: Request, jobName: string): NextResponse | null {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    if (process.env.NODE_ENV === 'production') {
      console.error(`[cron/${jobName}] CRON_SECRET is not set in production — refusing to run`);
      return NextResponse.json({ error: 'Cron secret not configured' }, { status: 503 });
    }
    return null;
  }
  const headerSecret = request.headers.get(CRON_SECRET_HEADER) ?? '';
  if (!secretsMatch(headerSecret, cronSecret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return null;
}
