import { NextResponse } from 'next/server';
import { requireAuthenticatedUser, authErrorResponse } from '@/server/auth/authorization';
import { completeFreelancerOnboarding } from '@/server/onboarding/freelancer.service';

/**
 * POST /api/onboarding/freelancer
 *
 * Mark a freelancer account as set up (no workspace is created). Profile
 * fields are saved separately through /api/talent/profile during the guided
 * setup. The client refreshes its session afterwards.
 */
export async function POST() {
  try {
    const user = await requireAuthenticatedUser();
    const result = await completeFreelancerOnboarding(user.id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return authErrorResponse(error);
  }
}
