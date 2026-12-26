import { db } from '@/server/db/client';
import { verifyNudgeToken } from './action-token';

/** What the one-tap page shows. Only ever built from a valid token. */
export type NudgeSummary =
  | { state: 'invalid' }
  | {
      state: 'pending' | 'answered';
      kind: 'approval';
      requesterName: string;
      taskName: string;
      projectName: string;
      note: string | null;
      /** Set once answered: what was decided. */
      status: 'PENDING' | 'APPROVED' | 'REJECTED';
    };

/**
 * Load what the token points at, for display. A token for an item that was
 * deleted, re-assigned to someone else, or is malformed all read as
 * 'invalid' — the page never reveals anything to the wrong person.
 */
export async function loadNudgeSummary(token: string): Promise<NudgeSummary> {
  const payload = verifyNudgeToken(token);
  if (!payload) return { state: 'invalid' };

  const approval = await db.approvalRequest.findUnique({
    where: { id: payload.id },
    select: {
      approverId: true,
      status: true,
      comment: true,
      task: { select: { name: true } },
      project: { select: { name: true } },
      requester: { select: { name: true, email: true } },
    },
  });
  if (!approval || approval.approverId !== payload.userId) return { state: 'invalid' };

  return {
    state: approval.status === 'PENDING' ? 'pending' : 'answered',
    kind: 'approval',
    requesterName: approval.requester?.name ?? approval.requester?.email ?? 'A teammate',
    taskName: approval.task.name,
    projectName: approval.project.name,
    note: approval.comment,
    status: approval.status as 'PENDING' | 'APPROVED' | 'REJECTED',
  };
}
