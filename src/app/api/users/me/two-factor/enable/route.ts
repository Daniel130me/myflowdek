import { NextResponse } from 'next/server';
import { RATE_LIMITS } from '@/lib/rate-limit';
import { requireAuthenticatedUser } from '@/server/auth/authorization';
import { apiError, validationError } from '@/server/http/responses';
import { limitOrNull } from '@/server/http/limits';
import { enableTwoFactor, twoFactorCodeSchema } from '@/server/auth/two-factor/two-factor.service';

/** POST /api/users/me/two-factor/enable — first correct code turns it on; returns backup codes once. */
export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const limited = limitOrNull(`two-factor:${user.id}`, RATE_LIMITS.accountSecurity);
    if (limited) return limited;
    const parsed = twoFactorCodeSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return validationError(parsed.error);
    return NextResponse.json(await enableTwoFactor(user.id, parsed.data.code));
  } catch (error) {
    return apiError(error, 'POST /api/users/me/two-factor/enable');
  }
}
