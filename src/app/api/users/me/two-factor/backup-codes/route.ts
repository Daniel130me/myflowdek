import { NextResponse } from 'next/server';
import { RATE_LIMITS } from '@/lib/rate-limit';
import { requireAuthenticatedUser } from '@/server/auth/authorization';
import { apiError, validationError } from '@/server/http/responses';
import { limitOrNull } from '@/server/http/limits';
import { regenerateBackupCodes } from '@/server/auth/two-factor/two-factor.service';
import { confirmIdentity, identitySchema } from '@/server/users/confirm-identity';

/** POST /api/users/me/two-factor/backup-codes — a fresh set (old ones stop working). */
export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const limited = limitOrNull(`two-factor:${user.id}`, RATE_LIMITS.accountSecurity);
    if (limited) return limited;
    const parsed = identitySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return validationError(parsed.error);
    await confirmIdentity(user.id, parsed.data, 'two_factor_backup_codes');
    return NextResponse.json(await regenerateBackupCodes(user.id));
  } catch (error) {
    return apiError(error, 'POST /api/users/me/two-factor/backup-codes');
  }
}
