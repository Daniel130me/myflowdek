import { NextResponse } from 'next/server';
import { requireAuthenticatedUser, authErrorResponse } from '@/server/auth/authorization';
import { startTeamWorkspace } from '@/server/onboarding/freelancer.service';

/**
 * POST /api/onboarding/team-workspace
 *
 * A set-up freelancer starts their own team workspace and switches to the
 * team view. The client refreshes its session afterwards.
 */
export async function POST() {
  try {
    const user = await requireAuthenticatedUser();
    const result = await startTeamWorkspace(user.id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return authErrorResponse(error);
  }
}
