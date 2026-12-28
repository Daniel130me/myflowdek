import { NextResponse } from 'next/server';
import { RATE_LIMITS } from '@/lib/rate-limit';
import { requireAuthenticatedUser } from '@/server/auth/authorization';
import { apiError, validationError } from '@/server/http/responses';
import { limitOrNull } from '@/server/http/limits';
import { disableTwoFactor } from '@/server/auth/two-factor/two-factor.service';
import { confirmIdentity, identitySchema } from '@/server/users/confirm-identity';

/** POST /api/users/me/two-factor/disable — turn it off after the password and a code. */
export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const limited = limitOrNull(`two-factor:${user.id}`, RATE_LIMITS.accountSecurity);
    if (limited) return limited;
    const parsed = identitySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return validationError(parsed.error);
    await confirmIdentity(user.id, parsed.data, 'two_factor_disable');
    await disableTwoFactor(user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error, 'POST /api/users/me/two-factor/disable');
  }
}
