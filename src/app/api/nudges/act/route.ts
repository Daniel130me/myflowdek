import { NextResponse } from 'next/server';
import { authErrorResponse } from '@/server/auth/authorization';
import { checkMutationLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { actOnNudge, nudgeActSchema } from '@/server/nudges/act.service';

/**
 * POST /api/nudges/act — approve or reject from a push notification button
 * or the one-tap page linked in an email.
 *
 * No session is required: the signed token in the body is the credential,
 * and it only works for the one person and item it was issued for. The
 * global /api mutation limit applies (proxy.ts) plus a tighter one here,
 * keyed by IP, against token guessing.
 */
export async function POST(request: Request) {
  const limited = checkMutationLimit(request, RATE_LIMITS.nudgeAction, 'nudge-act');
  if (limited) return limited;

  try {
    const parsed = nudgeActSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid request' }, { status: 400 });
    }
    const result = await actOnNudge(parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return authErrorResponse(error);
  }
}
