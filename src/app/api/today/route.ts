import { NextResponse } from 'next/server';
import { requireAuthenticatedUser, authErrorResponse } from '@/server/auth/authorization';
import { getToday } from '@/server/check-ins/today.service';

/** GET /api/today — what needs the signed-in person today (the "needs you" home). */
export async function GET() {
  try {
    const user = await requireAuthenticatedUser();
    return NextResponse.json(await getToday(user.id));
  } catch (error) {
    return authErrorResponse(error);
  }
}
