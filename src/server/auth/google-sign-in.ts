import { Prisma } from '@prisma/client';
import { db } from '@/server/db/client';
import { audit } from '@/server/audit/log';
import { newAccountDefaults } from '@/server/auth/account-defaults';
import { DEFAULT_ACCOUNT_FOCUS, type AccountFocus } from '@/shared/account/account-focus';
import type { GoogleSignInDenial } from '@/shared/auth/google-sign-in';

/**
 * Who a Google sign-in belongs to: an existing account, or a new one.
 *
 * Matching, in order:
 *   1. the account already linked to this Google id ("sub");
 *   2. otherwise the account with the same email, which gets linked now;
 *   3. otherwise a new account, with the sign-up choice the person made.
 *
 * Google only vouches for an address it has verified, so an unverified one
 * is refused. When linking to an account whose own email was never verified
 * but has a password, that password is removed and other sessions are
 * signed out: whoever set it may not own the inbox (someone can register
 * another person's address before they ever sign up). The owner can set a
 * new password from "Forgot password" at any time.
 */

/** The parts of Google's ID token we use. */
export interface GoogleClaims {
  sub: string;
  email?: string | null;
  email_verified?: boolean | null;
  name?: string | null;
}

/** The account fields a session needs (mirrors the credentials sign-in). */
export interface SignedInAccount {
  id: string;
  email: string;
  name?: string;
  jobTitle?: string;
  avatarColor?: string;
  onboardedAt?: Date | null;
  accountFocus: AccountFocus;
  sessionVersion: number;
}

export type GoogleSignInResult =
  | { ok: true; account: SignedInAccount; created: boolean; linked: boolean }
  | { ok: false; reason: GoogleSignInDenial };

const accountSelect = {
  id: true,
  email: true,
  name: true,
  jobTitle: true,
  avatarColor: true,
  onboardedAt: true,
  accountFocus: true,
  sessionVersion: true,
  status: true,
  googleSubject: true,
  passwordHash: true,
  emailVerifiedAt: true,
} satisfies Prisma.UserSelect;

type AccountRow = Prisma.UserGetPayload<{ select: typeof accountSelect }>;

function toSignedIn(row: AccountRow): SignedInAccount {
  return {
    id: row.id,
    email: row.email,
    name: row.name ?? undefined,
    jobTitle: row.jobTitle ?? undefined,
    avatarColor: row.avatarColor ?? undefined,
    onboardedAt: row.onboardedAt,
    accountFocus: row.accountFocus,
    sessionVersion: row.sessionVersion,
  };
}

export async function resolveGoogleSignIn(
  claims: GoogleClaims,
  signupFocus: AccountFocus | null,
): Promise<GoogleSignInResult> {
  const email = claims.email?.trim().toLowerCase();
  if (!email || claims.email_verified !== true) {
    await audit({ action: 'login_failed', meta: { method: 'google', reason: 'email_unverified' } });
    return { ok: false, reason: 'google_email_unverified' };
  }

  // 1. Already linked to this Google account.
  const linked = await db.user.findUnique({ where: { googleSubject: claims.sub }, select: accountSelect });
  if (linked) return finish(linked, { created: false, linked: false });

  // 2. An account with the same email: link it.
  const byEmail = await db.user.findUnique({ where: { email }, select: accountSelect });
  if (byEmail) {
    if (byEmail.googleSubject && byEmail.googleSubject !== claims.sub) {
      await audit({ userId: byEmail.id, action: 'login_failed', meta: { method: 'google', reason: 'linked_to_other_google_account' } });
      return { ok: false, reason: 'google_account_conflict' };
    }
    if (byEmail.status !== 'ACTIVE') return finish(byEmail, { created: false, linked: false });

    const untrustedPassword = Boolean(byEmail.passwordHash) && !byEmail.emailVerifiedAt;
    // Guarded on the row still being unlinked, so two first sign-ins at once can't both link.
    const result = await db.user.updateMany({
      where: { id: byEmail.id, googleSubject: null },
      data: {
        googleSubject: claims.sub,
        emailVerifiedAt: byEmail.emailVerifiedAt ?? new Date(),
        ...(untrustedPassword ? { passwordHash: null, sessionVersion: { increment: 1 } } : {}),
      },
    });
    const updated = await db.user.findUniqueOrThrow({ where: { id: byEmail.id }, select: accountSelect });
    if (result.count === 0 && updated.googleSubject !== claims.sub) {
      return { ok: false, reason: 'google_account_conflict' };
    }
    await audit({
      userId: updated.id,
      action: 'google_account_linked',
      meta: { removedUnverifiedPassword: untrustedPassword },
    });
    return finish(updated, { created: false, linked: true });
  }

  // 3. A new account.
  const focus = signupFocus ?? DEFAULT_ACCOUNT_FOCUS;
  try {
    const created = await db.user.create({
      data: {
        email,
        name: claims.name?.trim() || null,
        googleSubject: claims.sub,
        emailVerifiedAt: new Date(),
        ...newAccountDefaults(focus),
      },
      select: accountSelect,
    });
    await audit({ userId: created.id, action: 'register', meta: { method: 'google', accountFocus: focus } });
    return finish(created, { created: true, linked: false });
  } catch (error) {
    // The same person finishing Google sign-in twice at once: the other
    // request created the account, so sign in to it.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const winner = await db.user.findUnique({ where: { googleSubject: claims.sub }, select: accountSelect });
      if (winner) return finish(winner, { created: false, linked: false });
    }
    throw error;
  }
}

async function finish(row: AccountRow, flags: { created: boolean; linked: boolean }): Promise<GoogleSignInResult> {
  if (row.status !== 'ACTIVE') {
    await audit({ userId: row.id, action: 'login_failed', meta: { method: 'google', reason: 'inactive_account' } });
    return { ok: false, reason: 'account_inactive' };
  }
  await audit({ userId: row.id, action: 'login', meta: { method: 'google' } });
  return { ok: true, account: toSignedIn(row), ...flags };
}
