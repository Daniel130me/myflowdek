import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { requireSuperAdmin, authErrorResponse } from '@/server/auth/authorization';
import { ServiceError } from '@/server/http/errors';
import { disputeService } from '@/server/talent/dispute.service';
import { resolveDisputeSchema } from '@/server/talent/payment.schemas';

/**
 * POST /api/admin/disputes/:engagementId/resolve
 *
 * Decide a dispute: pay the professional, refund the client, or resume the
 * contract. Moves every held payment on it. SUPER_ADMIN only.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ engagementId: string }> },
) {
  try {
    const admin = await requireSuperAdmin();
    const { engagementId } = await params;
    const input = resolveDisputeSchema.parse(await req.json());
    return NextResponse.json(await disputeService.resolveDispute(admin.id, engagementId, input));
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid decision' }, { status: 400 });
    }
    return authErrorResponse(error);
  }
}
