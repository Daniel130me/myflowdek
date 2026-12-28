import { NextResponse } from 'next/server';
import { RATE_LIMITS } from '@/lib/rate-limit';
import { requireAuthenticatedUser } from '@/server/auth/authorization';
import { apiError, validationError } from '@/server/http/responses';
import { limitOrNull } from '@/server/http/limits';
import { confirmIdentity } from '@/server/users/confirm-identity';
import { cancelEmailChange, changeEmailSchema, requestEmailChange } from '@/server/users/email-change.service';

/** POST /api/users/me/email — ask to change the sign-in email (confirmed from the new inbox). */
export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const limited = limitOrNull(`email-change:${user.id}`, RATE_LIMITS.accountSecurity);
    if (limited) return limited;
    const parsed = changeEmailSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return validationError(parsed.error);
    await confirmIdentity(user.id, parsed.data, 'email_change');
    await requestEmailChange(user.id, parsed.data.newEmail);
    return NextResponse.json({ ok: true, pendingEmail: parsed.data.newEmail });
  } catch (error) {
    return apiError(error, 'POST /api/users/me/email');
  }
}

/** DELETE /api/users/me/email — cancel a change that hasn't been confirmed. */
export async function DELETE() {
  try {
    const user = await requireAuthenticatedUser();
    await cancelEmailChange(user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error, 'DELETE /api/users/me/email');
  }
}
