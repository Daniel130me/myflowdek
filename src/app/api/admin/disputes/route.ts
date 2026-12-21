import { NextResponse } from 'next/server';
import { requireSuperAdmin, authErrorResponse } from '@/server/auth/authorization';
import { disputeService } from '@/server/talent/dispute.service';

/**
 * GET /api/admin/disputes
 *
 * Talent contracts in dispute, with the money held on each. SUPER_ADMIN only.
 */
export async function GET() {
  try {
    await requireSuperAdmin();
    return NextResponse.json({ disputes: await disputeService.listOpenDisputes() });
  } catch (error) {
    return authErrorResponse(error);
  }
}
