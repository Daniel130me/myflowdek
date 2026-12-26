import { NextResponse } from 'next/server';
import { authErrorResponse } from '@/server/auth/authorization';
import { checkMutationLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { verifyNudgeToken } from '@/server/nudges/action-token';
import { recordCheckInWithToken, tokenCheckInSchema } from '@/server/check-ins/check-in.service';

/**
 * POST /api/check-ins/act — answer a check-in from a push button ("All on
 * track") or the one-tap page linked in the nudge. No session needed: the
 * signed token names the person and the day, and only that person's own
 * tasks can be answered.
 */
export async function POST(request: Request) {
  const limited = checkMutationLimit(request, RATE_LIMITS.nudgeAction, 'check-in-act');
  if (limited) return limited;
  try {
    const parsed = tokenCheckInSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    const result = await recordCheckInWithToken(verifyNudgeToken(parsed.data.token), parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return authErrorResponse(error);
  }
}
