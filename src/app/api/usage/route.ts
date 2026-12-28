import { NextResponse } from 'next/server';
import { z } from 'zod';
import { rateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { requireAuthenticatedUser } from '@/server/auth/authorization';
import { apiError } from '@/server/http/responses';
import { recordVisit } from '@/server/usage/usage.service';
import { isUsageArea } from '@/shared/usage/usage-areas';

const visitSchema = z.object({ area: z.string().refine(isUsageArea, 'Unknown area.') });

/**
 * POST /api/usage — "I opened this area today". Signed-in people only; only
 * known area keys are accepted, so nothing else can be stored.
 */
export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    if (!rateLimit(`usage:${user.id}`, RATE_LIMITS.usagePing).allowed) return new NextResponse(null, { status: 204 });

    const parsed = visitSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Unknown area.' }, { status: 400 });
    await recordVisit(user.id, parsed.data.area);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return apiError(error, 'POST /api/usage');
  }
}
