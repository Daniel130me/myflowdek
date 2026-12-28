import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientId, RATE_LIMITS } from '@/lib/rate-limit';
import { apiError, validationError } from '@/server/http/responses';
import { limitOrNull } from '@/server/http/limits';
import { confirmEmailChange } from '@/server/users/email-change.service';

const bodySchema = z.object({ token: z.string().min(1).max(200) });

/**
 * POST /api/auth/confirm-email-change — the link from the new inbox. The
 * token is the credential (no session needed: the link may be opened on
 * another device), so it is rate-limited per IP.
 */
export async function POST(request: Request) {
  try {
    const limited = limitOrNull(`confirm-email:${getClientId(request)}`, RATE_LIMITS.accountSecurity);
    if (limited) return limited;
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return validationError(parsed.error);
    return NextResponse.json(await confirmEmailChange(parsed.data.token));
  } catch (error) {
    return apiError(error, 'POST /api/auth/confirm-email-change');
  }
}
