import { NextResponse } from 'next/server';
import { requireAuthenticatedUser, authErrorResponse } from '@/server/auth/authorization';
import { changePasswordSchema, changeOwnPassword } from '@/server/users/profile.service';
import { rateLimit, RATE_LIMITS, retryAfterSeconds } from '@/lib/rate-limit';

/**
 * POST /api/users/me/password — change the signed-in user's password.
 *
 * Requires the current password, applies the shared password policy, is
 * rate-limited per user (each attempt runs bcrypt), and signs the account
 * out of every session, so the client sends the user back to sign-in.
 */
export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();

    const limit = rateLimit(`password-change:${user.id}`, RATE_LIMITS.forgotPassword);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many attempts. Please wait a minute and try again.' },
        { status: 429, headers: { 'Retry-After': String(retryAfterSeconds(limit.retryAfterMs ?? 0)) } },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' }, { status: 400 });
    }
    await changeOwnPassword(user.id, parsed.data);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return authErrorResponse(error);
  }
}
