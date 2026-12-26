import { z } from 'zod';
import { AuthError } from '@/server/auth/authorization';
import { resolveApproval } from '@/server/approvals/approval.service';
import { verifyNudgeToken } from './action-token';
import { nudgeApprovalResolved, NUDGE_PUSH_ACTIONS } from './approval-nudges';

/** Body of POST /api/nudges/act. The decision travels here, never in the link. */
export const nudgeActSchema = z.object({
  token: z.string().min(1).max(2048),
  decision: z.enum([NUDGE_PUSH_ACTIONS.approve, NUDGE_PUSH_ACTIONS.reject]),
  comment: z.string().trim().max(1000).optional(),
});

export type NudgeActInput = z.infer<typeof nudgeActSchema>;

/** One message for every bad token, so a probe cannot tell forged from expired. */
export const INVALID_NUDGE_LINK = 'This link has expired or is not valid. Open Swifter Manager to answer it there.';

/**
 * Carry out a decision taken from a push notification or the one-tap page.
 * The token identifies the item and the person; the approval rules (that
 * person, still pending, decided once) are the same as the in-app button's.
 */
export async function actOnNudge(input: NudgeActInput) {
  const payload = verifyNudgeToken(input.token);
  if (!payload) throw new AuthError(INVALID_NUDGE_LINK, 401);

  switch (payload.kind) {
    case 'checkin':
      // Check-ins are answered on their own endpoint (several tasks at once).
      throw new AuthError(INVALID_NUDGE_LINK, 401);
    case 'approval': {
      const approval = await resolveApproval(payload.id, payload.userId, {
        status: input.decision === NUDGE_PUSH_ACTIONS.approve ? 'APPROVED' : 'REJECTED',
        comment: input.comment,
      });
      void nudgeApprovalResolved(approval.id);
      return { kind: payload.kind, status: approval.status };
    }
  }
}
