import { NextResponse } from 'next/server';
import { getClientId, RATE_LIMITS } from '@/lib/rate-limit';
import { apiError } from '@/server/http/responses';
import { limitOrNull } from '@/server/http/limits';
import { EMAIL_CATEGORIES, readUnsubscribeToken, setEmailPreference } from '@/server/email/email-preferences';

/**
 * POST /api/email/unsubscribe?token=… — stop one kind of optional email.
 *
 * Mail apps call this directly for their "Unsubscribe" button (RFC 8058
 * one-click; the token is in the address). The /unsubscribe page calls it
 * too, after the person confirms. The signed token is the credential, so no
 * sign-in is needed; it can only turn off that one kind for that one person.
 * GET is deliberately not supported: link scanners open links, and must not
 * unsubscribe anyone by doing so.
 */
export async function POST(request: Request) {
  try {
    const limited = limitOrNull(`unsubscribe:${getClientId(request)}`, RATE_LIMITS.accountSecurity);
    if (limited) return limited;
    const token = new URL(request.url).searchParams.get('token') ?? '';
    const target = readUnsubscribeToken(token);
    const updated = target && (await setEmailPreference(target.userId, target.category, false, 'unsubscribe_link'));
    if (!target || !updated) return NextResponse.json({ error: 'This unsubscribe link is not valid.' }, { status: 400 });
    return NextResponse.json({ ok: true, label: EMAIL_CATEGORIES[target.category].label });
  } catch (error) {
    return apiError(error, 'POST /api/email/unsubscribe');
  }
}
