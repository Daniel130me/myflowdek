import { NextResponse } from 'next/server';
import { RATE_LIMITS } from '@/lib/rate-limit';
import { requireAuthenticatedUser } from '@/server/auth/authorization';
import { apiError } from '@/server/http/responses';
import { limitOrNull } from '@/server/http/limits';
import { startTwoFactorSetup } from '@/server/auth/two-factor/two-factor.service';

/** POST /api/users/me/two-factor/setup — a new secret and QR code; not required until enabled. */
export async function POST() {
  try {
    const user = await requireAuthenticatedUser();
    const limited = limitOrNull(`two-factor:${user.id}`, RATE_LIMITS.accountSecurity);
    if (limited) return limited;
    return NextResponse.json(await startTwoFactorSetup(user.id));
  } catch (error) {
    return apiError(error, 'POST /api/users/me/two-factor/setup');
  }
}
