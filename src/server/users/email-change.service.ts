import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { db } from '@/server/db/client';
import { audit } from '@/server/audit/log';
import { AuthError } from '@/server/auth/authorization';
import { sendEmail } from '@/server/email/service';
import { APP_BASE_URL, EMAIL_CHANGE_TOKEN_TTL_HOURS, TOKEN_LENGTH, TOKEN_TYPES } from '@/server/email/constants';
import { routes } from '@/shared/navigation/routes';

/**
 * Change of sign-in email, confirmed from the new inbox.
 *
 *   1. Request: the new address is kept as pendingEmail (the account email
 *      doesn't change yet), a link goes to the new address, and the current
 *      address is told a change was asked for.
 *   2. Confirm: opening the link moves the email over, marks it verified,
 *      signs the account out everywhere, and tells the old address.
 *
 * Like the other links, only a SHA-256 of the token is stored. The caller
 * confirms the person's identity before step 1 (see confirmIdentity).
 */

const HOUR_MS = 60 * 60 * 1000;

export const changeEmailSchema = z.object({
  newEmail: z.string().trim().toLowerCase().email('Enter a valid email address.').max(254),
  password: z.string().max(200).optional(),
  code: z.string().trim().max(32).optional(),
});

function newToken(): string {
  return randomBytes(Math.ceil(TOKEN_LENGTH / 2)).toString('hex').slice(0, TOKEN_LENGTH);
}

/** Stored form of a link token (exported for tests). */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

async function emailIsTaken(email: string, exceptUserId: string): Promise<boolean> {
  const owner = await db.user.findUnique({ where: { email }, select: { id: true } });
  return owner !== null && owner.id !== exceptUserId;
}

export async function requestEmailChange(userId: string, newEmail: string): Promise<void> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
  if (newEmail === user.email) throw new AuthError('That is already your email address.', 400);
  if (await emailIsTaken(newEmail, userId)) throw new AuthError('Another account already uses that email address.', 409);

  const rawToken = newToken();
  await db.$transaction([
    // Only the newest link works.
    db.verificationToken.updateMany({ where: { userId, type: TOKEN_TYPES.EMAIL_CHANGE, usedAt: null }, data: { usedAt: new Date() } }),
    db.verificationToken.create({
      data: { userId, token: hashToken(rawToken), type: TOKEN_TYPES.EMAIL_CHANGE, expiresAt: new Date(Date.now() + EMAIL_CHANGE_TOKEN_TTL_HOURS * HOUR_MS) },
    }),
    db.user.update({ where: { id: userId }, data: { pendingEmail: newEmail } }),
  ]);

  const link = `${APP_BASE_URL}${routes.confirmEmailChange()}?token=${rawToken}`;
  await Promise.all([
    sendEmail({
      to: newEmail,
      subject: 'Confirm your new Swifter Manager email',
      text: `Open this link to use ${newEmail} to sign in to Swifter Manager:\n\n${link}\n\nThe link expires in ${EMAIL_CHANGE_TOKEN_TTL_HOURS} hours. If you didn't ask for this, ignore this email.`,
    }),
    sendEmail({
      to: user.email,
      subject: 'Your Swifter Manager email is being changed',
      text: `Someone signed in to your Swifter Manager account asked to change its email to ${newEmail}. Nothing changes until that address confirms it.\n\nIf this wasn't you, change your password now and turn on two-step sign-in in Settings.`,
    }),
  ]);
  await audit({ userId, action: 'email_change_requested' });
}

/** Stop a pending change; the link already sent stops working. */
export async function cancelEmailChange(userId: string): Promise<void> {
  await db.$transaction([
    db.verificationToken.updateMany({ where: { userId, type: TOKEN_TYPES.EMAIL_CHANGE, usedAt: null }, data: { usedAt: new Date() } }),
    db.user.update({ where: { id: userId }, data: { pendingEmail: null } }),
  ]);
}

export async function confirmEmailChange(rawToken: string): Promise<{ email: string }> {
  const record = await db.verificationToken.findUnique({
    where: { token: hashToken(rawToken) },
    select: { id: true, type: true, usedAt: true, expiresAt: true, user: { select: { id: true, email: true, pendingEmail: true } } },
  });
  if (!record || record.type !== TOKEN_TYPES.EMAIL_CHANGE) throw new AuthError('This link is not valid.', 404);
  if (record.usedAt) throw new AuthError('This link has already been used.', 409);
  if (record.expiresAt < new Date()) throw new AuthError('This link has expired. Ask for a new one in Settings.', 410);

  const { user } = record;
  if (!user.pendingEmail) throw new AuthError('There is no email change waiting for this account.', 409);
  // Someone may have signed up with the address since the request.
  if (await emailIsTaken(user.pendingEmail, user.id)) throw new AuthError('Another account now uses that email address.', 409);

  const oldEmail = user.email;
  const newEmail = user.pendingEmail;
  await db.$transaction([
    db.verificationToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    db.user.update({
      where: { id: user.id },
      // New sign-in identity: every existing session signs in again.
      data: { email: newEmail, pendingEmail: null, emailVerifiedAt: new Date(), sessionVersion: { increment: 1 } },
    }),
  ]);
  await sendEmail({
    to: oldEmail,
    subject: 'Your Swifter Manager email was changed',
    text: `Your Swifter Manager account now signs in with ${newEmail}. If you didn't do this, reply to this email or contact support straight away.`,
  });
  await audit({ userId: user.id, action: 'email_changed' });
  return { email: newEmail };
}
