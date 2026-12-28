import { createHash } from 'node:crypto';
import type { ErrorSource } from '@prisma/client';
import { db } from '@/server/db/client';
import { sendEmail } from '@/server/email/service';
import { APP_BASE_URL } from '@/server/email/constants';
import { ServiceError } from '@/server/http/errors';
import { getSupportRecipients } from '@/server/support/support-contact';
import { toSafePath } from '@/shared/http/safe-path';
import { routes } from '@/shared/navigation/routes';

/**
 * Error alerts without an outside service.
 *
 * Crashes from the browser (error screens) and the server (unexpected 500s
 * and render errors) are grouped by fingerprint into one ErrorReport row
 * with a count. The first time an error is seen, or when it comes back after
 * being marked fixed, the support address gets one email, capped per hour so
 * a bad deploy can't flood the inbox.
 *
 * Recording never throws: reporting an error must not cause another one.
 */

export const ERROR_MESSAGE_MAX_LENGTH = 500;
export const ERROR_STACK_MAX_LENGTH = 4000;
/** Alert emails per rolling hour, across all errors. */
export const MAX_ERROR_ALERTS_PER_HOUR = 5;
const ONE_HOUR_MS = 60 * 60 * 1000;
/** Admin list page size. */
export const ERROR_LIST_LIMIT = 50;

export interface ErrorInput {
  source: ErrorSource;
  message: string;
  stack?: string | null;
  path?: string | null;
}

/**
 * Remove personal data and secrets that error messages tend to carry:
 * email addresses and long token-like strings (reset links, API keys).
 */
export function scrubErrorText(text: string): string {
  return text
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '[token]');
}

/**
 * Group "the same" error together: ids and numbers vary between occurrences
 * of one bug, so they are replaced before hashing. The first stack frame
 * separates two bugs that share a message.
 */
export function errorFingerprint(input: { source: ErrorSource; message: string; stack?: string | null }): string {
  const normalizedMessage = input.message
    .replace(/\b[a-z0-9]{20,}\b/gi, '<id>')
    .replace(/\d+/g, '<n>');
  const firstFrame = (input.stack ?? '')
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.startsWith('at '))
    ?.replace(/:\d+:\d+\)?$/, '') ?? '';
  return createHash('sha256').update(`${input.source}|${normalizedMessage}|${firstFrame}`).digest('hex');
}

function clean(input: ErrorInput) {
  const message = scrubErrorText(input.message || 'Unknown error').slice(0, ERROR_MESSAGE_MAX_LENGTH);
  const stack = input.stack ? scrubErrorText(input.stack).slice(0, ERROR_STACK_MAX_LENGTH) : null;
  return { source: input.source, message, stack, path: toSafePath(input.path) };
}

async function alertTeam(report: { message: string; source: ErrorSource; path: string | null; occurrences: number }) {
  const recipients = await getSupportRecipients();
  const where = report.path ? ` on ${report.path}` : '';
  const text = [
    `A ${report.source === 'CLIENT' ? 'browser' : 'server'} error happened${where}:`,
    '',
    report.message,
    '',
    report.occurrences > 1 ? `It has now happened ${report.occurrences} times.` : 'This is the first time it was seen.',
    `Details are on the admin page: ${APP_BASE_URL}${routes.admin()}`,
  ].join('\n');
  await Promise.all(recipients.map((to) => sendEmail({ to, subject: '[Swifter Manager] New error', text })));
}

/** Room left under the hourly alert cap. */
async function mayAlert(now: Date): Promise<boolean> {
  const recent = await db.errorReport.count({ where: { alertedAt: { gt: new Date(now.getTime() - ONE_HOUR_MS) } } });
  return recent < MAX_ERROR_ALERTS_PER_HOUR;
}

/**
 * Record one occurrence. A new error, or one that comes back after being
 * marked fixed, alerts the team (within the hourly cap).
 */
export async function recordError(input: ErrorInput): Promise<void> {
  try {
    const data = clean(input);
    const fingerprint = errorFingerprint(data);
    const now = new Date();

    const existing = await db.errorReport.findUnique({ where: { fingerprint }, select: { id: true, resolvedAt: true } });
    const report = existing
      ? await db.errorReport.update({
          where: { id: existing.id },
          data: { occurrences: { increment: 1 }, lastSeenAt: now, resolvedAt: null, path: data.path ?? undefined },
          select: { id: true, occurrences: true },
        })
      : await db.errorReport.create({ data: { ...data, fingerprint }, select: { id: true, occurrences: true } });

    const isNewOrBack = !existing || existing.resolvedAt !== null;
    if (isNewOrBack && (await mayAlert(now))) {
      await db.errorReport.update({ where: { id: report.id }, data: { alertedAt: now } });
      await alertTeam({ ...data, occurrences: report.occurrences });
    }
  } catch (error) {
    // Two of the same new error at once can race on the unique fingerprint;
    // losing one count is fine. Anything else is only logged.
    console.error('[errors] could not record an error report:', error instanceof Error ? error.message : error);
  }
}

/** Record an unexpected server error caught by an API helper. */
export function recordServerError(error: unknown, path?: string | null): Promise<void> {
  const asError = error instanceof Error ? error : new Error(String(error));
  return recordError({ source: 'SERVER', message: asError.message, stack: asError.stack, path });
}

/** Open errors first by recency, or the fixed ones. */
export async function listErrorReports(state: 'open' | 'resolved') {
  return db.errorReport.findMany({
    where: { resolvedAt: state === 'open' ? null : { not: null } },
    orderBy: { lastSeenAt: 'desc' },
    take: ERROR_LIST_LIMIT,
    select: { id: true, source: true, message: true, stack: true, path: true, occurrences: true, firstSeenAt: true, lastSeenAt: true, resolvedAt: true },
  });
}

/** Mark fixed (it reopens by itself if it happens again), or reopen. */
export async function setErrorReportResolved(id: string, resolved: boolean) {
  const updated = await db.errorReport.updateMany({ where: { id }, data: { resolvedAt: resolved ? new Date() : null } });
  if (updated.count === 0) throw new ServiceError('That error report no longer exists.', 404);
}
