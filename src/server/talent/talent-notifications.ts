import type { Prisma } from '@prisma/client';
import { db } from '@/server/db/client';
import { APP_BASE_URL, EMAIL_BRAND_COLOR } from '@/server/email/constants';
import { escapeHtml } from '@/server/email/escape-html';
import { sendEmail, type EmailParams } from '@/server/email/service';
import { withUnsubscribe } from '@/server/email/email-preferences';
import { toSafeRedirect } from '@/shared/navigation/safe-redirect';

/**
 * Talent Network notices: one place that decides what each step tells the
 * other person, where tapping it goes, and whether it also sends an email.
 *
 * Usage, inside the same transaction as the change it describes:
 *
 *   const email = await recordTalentNotice(tx, { type, recipientId, ... });
 *   ...transaction commits...
 *   await deliverTalentEmails([email]);
 *
 * The in-app notice commits or rolls back with the change. Emails are sent
 * only after the commit, so nobody is emailed about something that did not
 * happen; an email failure never undoes the change.
 */

interface NoticeTemplate {
  /** In-app text. `actor` is who did it, `subject` the thing it was done to. */
  message: (actor: string, subject: string, detail: string | null) => string;
  /**
   * Whether this step also emails the recipient. Steps that need them to act
   * (answer an invitation or offer, review work) or that move money do;
   * the rest stay in-app to keep email worth opening.
   */
  email: boolean;
  /** Button text in the email. */
  action: string;
}

const TEMPLATES = {
  talent_invitation: {
    message: (actor, subject) => `${actor} invited you to work on "${subject}".`,
    email: true,
    action: 'See the invitation',
  },
  talent_invitation_accepted: {
    message: (actor, subject) => `${actor} accepted your invitation for "${subject}".`,
    email: false,
    action: 'Open the task',
  },
  talent_invitation_declined: {
    message: (actor, subject) => `${actor} declined your invitation for "${subject}".`,
    email: false,
    action: 'Open the task',
  },
  talent_proposal: {
    message: (actor, subject) => `${actor} sent a proposal for "${subject}".`,
    email: true,
    action: 'Review the proposal',
  },
  talent_proposal_shortlisted: {
    message: (_actor, subject) => `Your proposal for "${subject}" was shortlisted.`,
    email: false,
    action: 'See the opportunity',
  },
  talent_proposal_rejected: {
    message: (_actor, subject) => `Your proposal for "${subject}" wasn't chosen this time.`,
    email: false,
    action: 'See the opportunity',
  },
  talent_proposal_accepted: {
    message: (actor, subject) => `${actor} accepted your proposal for "${subject}".`,
    email: true,
    action: 'See the contract',
  },
  talent_engagement_offer: {
    message: (actor, subject) => `${actor} sent you a contract offer for "${subject}".`,
    email: true,
    action: 'Review the offer',
  },
  talent_engagement_accepted: {
    message: (actor, subject) => `${actor} accepted your contract offer for "${subject}".`,
    email: true,
    action: 'Open the contract',
  },
  talent_engagement_declined: {
    message: (actor, subject) => `${actor} declined your contract offer for "${subject}".`,
    email: false,
    action: 'Open the contract',
  },
  talent_milestone_submitted: {
    message: (actor, subject) => `${actor} submitted "${subject}" for your review.`,
    email: true,
    action: 'Review the work',
  },
  talent_milestone_approved: {
    message: (actor, subject) => `${actor} approved "${subject}".`,
    email: false,
    action: 'Open the contract',
  },
  talent_milestone_revision: {
    message: (actor, subject, detail) => `${actor} asked for changes to "${subject}".${detail ? ` What to change: ${detail}` : ''}`,
    email: true,
    action: 'See what to change',
  },
  talent_deliverable_submitted: {
    message: (actor, subject) => `${actor} added the deliverable "${subject}".`,
    email: false,
    action: 'Open the contract',
  },
  talent_work_submitted: {
    message: (actor, subject) => `${actor} submitted the final work for "${subject}".`,
    email: true,
    action: 'Review the work',
  },
  talent_engagement_completed: {
    message: (actor, subject) => `${actor} approved your work and completed "${subject}".`,
    email: true,
    action: 'Open the contract',
  },
  talent_engagement_cancelled: {
    message: (actor, subject, detail) => `${actor} cancelled the contract "${subject}".${detail ? ` Reason: ${detail}` : ''}`,
    email: true,
    action: 'Open the contract',
  },
  talent_engagement_disputed: {
    message: (actor, subject, detail) => `${actor} opened a dispute on "${subject}".${detail ? ` Reason: ${detail}` : ''}`,
    email: true,
    action: 'Open the contract',
  },
  talent_payment_funded: {
    message: (_actor, subject, detail) => `Your payment${detail ? ` of ${detail}` : ''} for "${subject}" is now held safely. You can start or carry on the work.`,
    email: true,
    action: 'Open the contract',
  },
  talent_payment_released: {
    message: (_actor, subject, detail) => `${detail ?? 'A payment'} for "${subject}" is on its way to your bank.`,
    email: true,
    action: 'Open the contract',
  },
  talent_payout_failed: {
    message: (_actor, subject, detail) =>
      `${detail ?? 'A payment'} for "${subject}" didn't reach your bank. Check your bank details; the money is still held for you.`,
    email: true,
    action: 'Check bank details',
  },
  talent_payout_failed_client: {
    message: (_actor, subject, detail) =>
      `The payout of ${detail ?? 'the payment'} for "${subject}" didn't reach the freelancer's bank. The money is still held, so you can release it again.`,
    email: true,
    action: 'Open the contract',
  },
  talent_payment_refunded: {
    message: (_actor, subject, detail) => `${detail ?? 'The held payment'} for "${subject}" is being returned to the client.`,
    email: true,
    action: 'Open the contract',
  },
  talent_dispute_resolved: {
    message: (_actor, subject, detail) => `The dispute on "${subject}" was decided: ${detail ?? 'see the contract for details'}.`,
    email: true,
    action: 'Open the contract',
  },
} satisfies Record<string, NoticeTemplate>;

export type TalentNoticeType = keyof typeof TEMPLATES;
export const TALENT_NOTICE_TYPES = Object.keys(TEMPLATES) as TalentNoticeType[];

/** Long free text (a cancellation reason) is cut so a notice stays a notice. */
export const NOTICE_DETAIL_MAX_LENGTH = 280;
/** Name shown when the person who acted has none on their account. */
const FALLBACK_ACTOR_NAME = 'A Swifter Manager user';

export interface TalentNotice {
  type: TalentNoticeType;
  recipientId: string;
  actorId: string | null;
  /** What it's about: a task, opportunity, contract or milestone title. */
  subject: string;
  /** In-app path the notice opens. Must be a same-origin path. */
  link: string;
  /** Free text or an amount the template mentions (reason, "₦50,000"). */
  detail?: string | null;
  /** Set only when the recipient is a member of that project (team side). */
  projectId?: string | null;
  taskId?: string | null;
}

/** An email waiting for the change to commit (see deliverTalentEmails). */
export type PendingTalentEmail = EmailParams;

function trimDetail(detail: string | null | undefined): string | null {
  const value = detail?.trim();
  if (!value) return null;
  return value.length > NOTICE_DETAIL_MAX_LENGTH ? `${value.slice(0, NOTICE_DETAIL_MAX_LENGTH - 1)}…` : value;
}

/** Build the notice text without touching the database (also used by tests). */
export function renderTalentNotice(type: TalentNoticeType, actorName: string | null | undefined, subject: string, detail?: string | null) {
  const template: NoticeTemplate = TEMPLATES[type];
  return {
    message: template.message(actorName?.trim() || FALLBACK_ACTOR_NAME, subject, trimDetail(detail)),
    sendsEmail: template.email,
    action: template.action,
  };
}

/**
 * Store the in-app notice (in the caller's transaction) and return the email
 * to send after commit, or null when this step does not email or the
 * recipient's account is not active. One query reads both people.
 */
export async function recordTalentNotice(tx: Prisma.TransactionClient, notice: TalentNotice): Promise<PendingTalentEmail | null> {
  // Links are written only by server code, but a bad one must never be
  // stored: the client navigates to it. Anything off-site is dropped.
  const link = toSafeRedirect(notice.link);

  const people = await tx.user.findMany({
    where: { id: { in: notice.actorId ? [notice.recipientId, notice.actorId] : [notice.recipientId] } },
    select: { id: true, name: true, email: true, status: true, emailTalentUpdates: true },
  });
  const recipient = people.find(({ id }) => id === notice.recipientId);
  const actor = notice.actorId ? people.find(({ id }) => id === notice.actorId) : null;
  const { message, sendsEmail, action } = renderTalentNotice(notice.type, actor?.name, notice.subject, notice.detail);

  await tx.notification.create({
    data: {
      userId: notice.recipientId,
      actorId: notice.actorId,
      type: notice.type,
      message,
      link,
      projectId: notice.projectId ?? null,
      taskId: notice.taskId ?? null,
    },
  });

  // The in-app notice above always stays; the email respects their setting.
  if (!sendsEmail || !recipient || recipient.status !== 'ACTIVE' || !recipient.emailTalentUpdates) return null;
  return withUnsubscribe(buildEmail(recipient.email, message, action, link), recipient.id, 'talent');
}

/** Mail subjects must be one line; long ones are cut. */
const EMAIL_SUBJECT_MAX_LENGTH = 120;
function emailSubject(message: string): string {
  const oneLine = message.replace(/\s+/g, ' ').trim();
  return oneLine.length > EMAIL_SUBJECT_MAX_LENGTH ? `${oneLine.slice(0, EMAIL_SUBJECT_MAX_LENGTH - 1)}…` : oneLine;
}

function buildEmail(to: string, message: string, action: string, link: string | null): PendingTalentEmail {
  const url = `${APP_BASE_URL}${link ?? '/'}`;
  const footer = 'You get this email because of your work on Swifter Manager.';
  return {
    to,
    subject: emailSubject(message),
    text: `${message}\n\n${action}: ${url}\n\n${footer}`,
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
        <p style="font-size: 16px; line-height: 1.5; color: #111827;">${escapeHtml(message)}</p>
        <p style="margin: 24px 0;">
          <a href="${escapeHtml(url)}" style="background: ${EMAIL_BRAND_COLOR}; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; display: inline-block;">${escapeHtml(action)}</a>
        </p>
        <p style="color: #6B7280; font-size: 13px;">${footer}</p>
      </div>
    `,
  };
}

/** Send the emails collected during a committed change. Never throws. */
export async function deliverTalentEmails(emails: Array<PendingTalentEmail | null | undefined>): Promise<void> {
  const ready = emails.filter((email): email is PendingTalentEmail => Boolean(email));
  const results = await Promise.allSettled(ready.map((email) => sendEmail(email)));
  for (const result of results) {
    if (result.status === 'rejected') {
      console.error('[talent-notifications] email failed:', result.reason instanceof Error ? result.reason.message : result.reason);
    }
  }
}

/** Records a notice inside the running transaction (see runWithTalentNotices). */
export type NotifyFn = (notice: TalentNotice) => Promise<void>;

/**
 * Run a change in one transaction, recording its notices with it, and send
 * the notice emails only after it commits. A failed change sends nothing.
 */
export async function runWithTalentNotices<T>(
  work: (tx: Prisma.TransactionClient, notify: NotifyFn) => Promise<T>,
  options?: { timeout?: number },
): Promise<T> {
  const emails: PendingTalentEmail[] = [];
  const result = await db.$transaction(async (tx) => {
    const notify: NotifyFn = async (notice) => {
      const email = await recordTalentNotice(tx, notice);
      if (email) emails.push(email);
    };
    return work(tx, notify);
  }, options);
  await deliverTalentEmails(emails);
  return result;
}
