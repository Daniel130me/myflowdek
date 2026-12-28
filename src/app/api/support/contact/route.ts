import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getClientId, rateLimit, RATE_LIMITS, retryAfterSeconds } from '@/lib/rate-limit';
import { apiError } from '@/server/http/responses';
import { contactMessageSchema, createContactMessage, isLikelyBot } from '@/server/support/support-message.service';

/**
 * POST /api/support/contact — the public contact form.
 *
 * Open to anyone (signed in or not), so it is rate-limited per IP, and a
 * hidden honeypot field quietly drops bot submissions: the bot sees success
 * and nothing is stored or emailed.
 */
export async function POST(request: Request) {
  try {
    const limit = rateLimit(`support-contact:${getClientId(request)}`, RATE_LIMITS.supportMessage);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'You have sent several messages already. Please wait a few minutes and try again.' },
        { status: 429, headers: { 'Retry-After': String(retryAfterSeconds(limit.retryAfterMs ?? 0)) } },
      );
    }

    const parsed = contactMessageSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Check the form and try again.' }, { status: 400 });
    }
    if (isLikelyBot(parsed.data)) return NextResponse.json({ ok: true });

    const session = await getServerSession(authOptions);
    await createContactMessage(parsed.data, session?.user?.id ?? null);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error, 'POST /api/support/contact');
  }
}
