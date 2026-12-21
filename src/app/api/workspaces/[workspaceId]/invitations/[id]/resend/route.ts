import { NextResponse } from 'next/server';
import {
  requireAuthenticatedUser,
  requireWorkspaceCapability,
  authErrorResponse,
} from '@/server/auth/authorization';
import { resendInvitation } from '@/server/invitations/service';
import {
  INVITATION_RESEND_COOLDOWN_MS,
  INVITATION_RESENDS_PER_HOUR,
} from '@/server/invitations/constants';
import { rateLimit, retryAfterSeconds } from '@/lib/rate-limit';

const HOUR_MS = 60 * 60 * 1000;

/**
 * POST /api/workspaces/:workspaceId/invitations/:id/resend
 *
 * Email a pending or expired invitation again with a fresh link (the old
 * link stops working). OWNER/ADMIN only, same as creating one.
 *
 * Limits: one resend per invitation per cooldown, and a per-person hourly
 * cap, so the endpoint cannot be used to flood an inbox.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ workspaceId: string; id: string }> },
) {
  try {
    const user = await requireAuthenticatedUser();
    const { workspaceId, id } = await params;

    await requireWorkspaceCapability(user.id, workspaceId, 'INVITE_MEMBERS');

    const perInvitation = rateLimit(`invitation-resend:${id}`, {
      maxRequests: 1,
      windowMs: INVITATION_RESEND_COOLDOWN_MS,
    });
    const perUser = perInvitation.allowed
      ? rateLimit(`invitation-resend-user:${user.id}`, { maxRequests: INVITATION_RESENDS_PER_HOUR, windowMs: HOUR_MS })
      : perInvitation;
    if (!perUser.allowed) {
      const retryAfter = retryAfterSeconds(perUser.retryAfterMs ?? 0);
      return NextResponse.json(
        { error: `Please wait ${retryAfter} seconds before resending.` },
        { status: 429, headers: { 'Retry-After': String(retryAfter) } },
      );
    }

    const invitation = await resendInvitation(workspaceId, id, user.id);
    return NextResponse.json({ invitation });
  } catch (error) {
    return authErrorResponse(error);
  }
}
