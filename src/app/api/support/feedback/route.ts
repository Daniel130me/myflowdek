import { NextResponse } from 'next/server';
import { rateLimit, RATE_LIMITS, retryAfterSeconds } from '@/lib/rate-limit';
import { requireAuthenticatedUser } from '@/server/auth/authorization';
import { apiError } from '@/server/http/responses';
import { createFeedback, feedbackSchema } from '@/server/support/support-message.service';

/** POST /api/support/feedback — an idea or problem report from a signed-in person. */
export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const limit = rateLimit(`support-feedback:${user.id}`, RATE_LIMITS.supportMessage);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'You have sent several messages already. Please wait a few minutes and try again.' },
        { status: 429, headers: { 'Retry-After': String(retryAfterSeconds(limit.retryAfterMs ?? 0)) } },
      );
    }

    const parsed = feedbackSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Check the form and try again.' }, { status: 400 });
    }
    await createFeedback({ id: user.id, email: user.email, name: user.name ?? null }, parsed.data);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error, 'POST /api/support/feedback');
  }
}
