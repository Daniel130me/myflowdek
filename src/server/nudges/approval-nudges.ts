import { db } from '@/server/db/client';
import { APP_BASE_URL, EMAIL_BRAND_COLOR } from '@/server/email/constants';
import { escapeHtml } from '@/server/email/escape-html';
import { sendEmail } from '@/server/email/service';
import { withUnsubscribe } from '@/server/email/email-preferences';
import { createNotification } from '@/server/notifications/notification.service';
import { NOTIFICATION_TYPES } from '@/server/notifications/constants';
import { routes } from '@/shared/navigation/routes';
import { createNudgeToken, NUDGE_TOKEN_TTL_MS } from './action-token';
import { sendPushToUser } from './push.service';

/**
 * Approval nudges: the approver hears about a request wherever they are —
 * in the app, as a push notification with Approve / Reject buttons, and by
 * email with a one-tap link — and the requester hears the answer.
 *
 * Every function here runs AFTER the approval change has been saved and
 * never throws: a failed push or email must not undo or fail the approval.
 * The push and email for one event go out in parallel.
 */

/** Push action ids, shared with the service worker (public/sw.js). */
export const NUDGE_PUSH_ACTIONS = { approve: 'approve', reject: 'reject' } as const;

/** How long the emailed link works, in whole days, for the email's wording. */
const LINK_VALID_DAYS = Math.round(NUDGE_TOKEN_TTL_MS / (24 * 60 * 60 * 1000));

/** Keeps push and email titles readable on a lock screen. */
const MAX_TASK_NAME_IN_TITLE = 60;

function shorten(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

const approvalContext = {
  id: true,
  projectId: true,
  taskId: true,
  status: true,
  comment: true,
  task: { select: { name: true } },
  project: { select: { name: true } },
  requester: { select: { id: true, name: true, email: true } },
  approver: { select: { id: true, name: true, email: true, emailApprovalReminders: true } },
} as const;

/** Tell the approver they have something to approve. */
export async function nudgeApprovalRequested(approvalId: string): Promise<void> {
  try {
    const approval = await db.approvalRequest.findUnique({ where: { id: approvalId }, select: approvalContext });
    if (!approval?.approver || approval.status !== 'PENDING') return;

    const approver = approval.approver;
    const requesterName = approval.requester?.name ?? approval.requester?.email ?? 'A teammate';
    const taskName = shorten(approval.task.name, MAX_TASK_NAME_IN_TITLE);
    const token = createNudgeToken({ kind: 'approval', id: approval.id, userId: approver.id });
    const actionPath = routes.nudgeAction(token);
    const message = `${requesterName} asked you to approve "${taskName}".`;

    await Promise.all([
      createNotification(approver.id, NOTIFICATION_TYPES.APPROVAL, message, {
        actorId: approval.requester?.id ?? null,
        projectId: approval.projectId,
        taskId: approval.taskId,
      }),
      sendPushToUser(approver.id, {
        title: 'Approval needed',
        body: message,
        url: actionPath,
        tag: `approval-${approval.id}`,
        nudge: {
          token,
          actions: [
            { action: NUDGE_PUSH_ACTIONS.approve, title: 'Approve' },
            { action: NUDGE_PUSH_ACTIONS.reject, title: 'Reject' },
          ],
        },
      }),
      // In-app and push always; the email respects their setting.
      approver.emailApprovalReminders && sendApprovalEmail({
        userId: approver.id,
        to: approver.email,
        requesterName,
        taskName: approval.task.name,
        projectName: approval.project.name,
        note: approval.comment,
        link: `${APP_BASE_URL}${actionPath}`,
      }),
    ]);
  } catch (error) {
    console.error('[nudges] approval request nudge failed', (error as Error).message);
  }
}

/** Tell the requester how their approval was answered. In-app and push only: no email for news. */
export async function nudgeApprovalResolved(approvalId: string): Promise<void> {
  try {
    const approval = await db.approvalRequest.findUnique({ where: { id: approvalId }, select: approvalContext });
    if (!approval?.requester || approval.status === 'PENDING') return;
    // Approving your own request needs no announcement.
    if (approval.requester.id === approval.approver?.id) return;

    const approverName = approval.approver?.name ?? approval.approver?.email ?? 'The approver';
    const verdict = approval.status === 'APPROVED' ? 'approved' : 'rejected';
    const message = `${approverName} ${verdict} "${shorten(approval.task.name, MAX_TASK_NAME_IN_TITLE)}".`;

    await Promise.all([
      createNotification(approval.requester.id, NOTIFICATION_TYPES.APPROVAL, message, {
        actorId: approval.approver?.id ?? null,
        projectId: approval.projectId,
        taskId: approval.taskId,
      }),
      sendPushToUser(approval.requester.id, {
        title: approval.status === 'APPROVED' ? 'Approved' : 'Rejected',
        body: message,
        url: routes.task(approval.projectId, approval.taskId),
        tag: `approval-${approval.id}`,
      }),
    ]);
  } catch (error) {
    console.error('[nudges] approval result nudge failed', (error as Error).message);
  }
}

async function sendApprovalEmail(input: {
  userId: string; to: string; requesterName: string; taskName: string; projectName: string; note: string | null; link: string;
}): Promise<void> {
  const { userId, to, requesterName, taskName, projectName, note, link } = input;
  const noteText = note ? `\n\nTheir note: "${note}"` : '';
  const ok = await sendEmail(withUnsubscribe({
    to,
    subject: `Approval needed: ${shorten(taskName, MAX_TASK_NAME_IN_TITLE)}`,
    text: `${requesterName} asked you to approve "${taskName}" in ${projectName}.${noteText}\n\nApprove or reject in one tap:\n${link}\n\nThe link works for ${LINK_VALID_DAYS} days and only for you.`,
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
        <h2 style="color: ${EMAIL_BRAND_COLOR};">Approval needed</h2>
        <p><strong>${escapeHtml(requesterName)}</strong> asked you to approve <strong>${escapeHtml(taskName)}</strong> in ${escapeHtml(projectName)}.</p>
        ${note ? `<p style="color: #374151; border-left: 3px solid #E5E7EB; padding-left: 12px;">${escapeHtml(note)}</p>` : ''}
        <p style="margin: 24px 0;">
          <a href="${link}" style="background: ${EMAIL_BRAND_COLOR}; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; display: inline-block;">Approve or reject</a>
        </p>
        <p style="color: #6B7280; font-size: 13px;">One tap, no sign-in. The link works for ${LINK_VALID_DAYS} days and only for you.</p>
      </div>
    `,
  }, userId, 'approvals'));
  if (!ok) console.error('[nudges] approval email was not sent');
}
