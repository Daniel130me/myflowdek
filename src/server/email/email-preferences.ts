import { createHmac, timingSafeEqual } from 'node:crypto';
import { db } from '@/server/db/client';
import { audit } from '@/server/audit/log';
import { APP_BASE_URL } from './constants';
import type { EmailParams } from './service';
import { routes } from '@/shared/navigation/routes';

/**
 * Optional emails and how to stop them.
 *
 * Three kinds of email are optional (each a setting on the user, on by
 * default). Account and security emails (verification, password reset,
 * invitations, email change) always go out and have no unsubscribe link.
 *
 * Every optional email carries an unsubscribe link and the List-Unsubscribe
 * headers mail apps use for their own "Unsubscribe" button. The link holds a
 * signature over the person and the kind of email, so it needs no sign-in
 * and can only turn off that one kind for that one person.
 */

export const EMAIL_CATEGORIES = {
  talent: { field: 'emailTalentUpdates', label: 'Talent network updates' },
  approvals: { field: 'emailApprovalReminders', label: 'Approval reminders' },
  // The check-in setting also covers phone notifications: turning check-ins off stops both.
  checkIns: { field: 'checkInsEnabled', label: 'Daily check-ins' },
} as const;

export type EmailCategory = keyof typeof EMAIL_CATEGORIES;
type PreferenceField = (typeof EMAIL_CATEGORIES)[EmailCategory]['field'];

export function isEmailCategory(value: unknown): value is EmailCategory {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(EMAIL_CATEGORIES, value);
}

/** Separates these signatures from any other use of the same secret. */
const SIGNATURE_CONTEXT = 'swifter-manager:email-unsubscribe:v1';

function signingSecret(): string {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error('[email] NEXTAUTH_SECRET is needed to sign unsubscribe links.');
  return secret;
}

function signature(userId: string, category: EmailCategory): string {
  return createHmac('sha256', signingSecret()).update(`${SIGNATURE_CONTEXT}|${userId}|${category}`).digest('base64url');
}

export function unsubscribeToken(userId: string, category: EmailCategory): string {
  return `${userId}.${category}.${signature(userId, category)}`;
}

/** The person and kind of email a link is for, or null if it was altered. */
export function readUnsubscribeToken(token: string): { userId: string; category: EmailCategory } | null {
  const [userId, category, given, ...rest] = token.split('.');
  if (!userId || !given || rest.length > 0 || !isEmailCategory(category)) return null;
  const expected = Buffer.from(signature(userId, category));
  const actual = Buffer.from(given);
  return expected.length === actual.length && timingSafeEqual(expected, actual) ? { userId, category } : null;
}

/** Page a person opens from the email. */
export function unsubscribePageUrl(userId: string, category: EmailCategory): string {
  return `${APP_BASE_URL}${routes.unsubscribe()}?token=${encodeURIComponent(unsubscribeToken(userId, category))}`;
}

/**
 * Add the unsubscribe footer and headers to an optional email. The header
 * points at the one-click endpoint (RFC 8058); the footer at a page that
 * asks first, so a link scanner can't unsubscribe anyone by opening it.
 */
export function withUnsubscribe(email: EmailParams, userId: string, category: EmailCategory): EmailParams {
  const pageUrl = unsubscribePageUrl(userId, category);
  const oneClickUrl = `${APP_BASE_URL}/api/email/unsubscribe?token=${encodeURIComponent(unsubscribeToken(userId, category))}`;
  const label = EMAIL_CATEGORIES[category].label.toLowerCase();
  return {
    ...email,
    text: `${email.text}\n\n—\nStop ${label} emails: ${pageUrl}\nOr choose which emails you get in Settings.`,
    html: email.html
      ? `${email.html}<p style="color:#9CA3AF;font-size:12px;font-family:sans-serif;max-width:480px;margin:16px auto 0;">Don't want ${label} emails? <a href="${pageUrl}" style="color:#9CA3AF;">Unsubscribe</a> or choose in Settings.</p>`
      : undefined,
    headers: {
      ...email.headers,
      'List-Unsubscribe': `<${oneClickUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
}

/**
 * Turn one kind of optional email on or off. Returns false when there is no
 * such account (an old link for an account that no longer exists).
 */
export async function setEmailPreference(userId: string, category: EmailCategory, enabled: boolean, via: 'settings' | 'unsubscribe_link'): Promise<boolean> {
  const field: PreferenceField = EMAIL_CATEGORIES[category].field;
  const { count } = await db.user.updateMany({ where: { id: userId }, data: { [field]: enabled } });
  if (count === 0) return false;
  await audit({ userId, action: 'email_preference_changed', meta: { category, enabled, via } });
  return true;
}
