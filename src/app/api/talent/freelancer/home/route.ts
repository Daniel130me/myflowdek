import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/server/auth/authorization';
import { apiError } from '@/server/http/responses';
import { getFreelancerHome } from '@/server/talent/freelancer-home.service';

/**
 * GET /api/talent/freelancer/home
 *
 * The signed-in person's freelancer home: profile state, what waits on them,
 * open proposals, active contracts, money paid and held, and payout bank.
 * Only ever the caller's own data.
 */
export async function GET() {
  try {
    const user = await requireAuthenticatedUser();
    return NextResponse.json(await getFreelancerHome(user.id));
  } catch (error) {
    return apiError(error, 'GET /api/talent/freelancer/home');
  }
}
