import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db } from '@/server/db/client';
import { audit } from '@/server/audit/log';
import { AuthError } from '@/server/auth/authorization';
import { verifySecondFactor } from '@/server/auth/two-factor/two-factor.service';

/**
 * Ask again before a sensitive account change (turning off two-step
 * sign-in, changing email, deleting the account): being signed in isn't
 * enough, because a session can be left open on a shared computer.
 *
 * - An account with a password must give it.
 * - An account with two-step sign-in on must give a code (app or backup).
 * - An account with neither (Google sign-in only) relies on its session;
 *   callers add their own confirmation where it matters (deleting).
 *
 * Routes that call this are rate-limited, since each try runs bcrypt.
 */

export const identitySchema = z.object({
  password: z.string().max(200).optional(),
  code: z.string().trim().max(32).optional(),
});
export type IdentityInput = z.infer<typeof identitySchema>;

/** What a person must provide, for the Settings page to show the right fields. */
export async function identityRequirements(userId: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true, twoFactorEnabledAt: true } });
  return { password: user.passwordHash !== null, code: user.twoFactorEnabledAt !== null };
}

export async function confirmIdentity(userId: string, input: IdentityInput, action: string): Promise<void> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true, twoFactorEnabledAt: true } });

  if (user.passwordHash) {
    const matches = input.password ? await bcrypt.compare(input.password, user.passwordHash) : false;
    if (!matches) {
      await audit({ userId, action: 'identity_check_failed', meta: { for: action, reason: 'password' } });
      throw new AuthError(input.password ? 'Your password is incorrect.' : 'Enter your password.', 400);
    }
  }

  if (user.twoFactorEnabledAt) {
    const proved = input.code ? await verifySecondFactor(userId, input.code) : null;
    if (!proved) {
      await audit({ userId, action: 'identity_check_failed', meta: { for: action, reason: 'two_factor' } });
      throw new AuthError(input.code ? "That code didn't work." : 'Enter a code from your authenticator app.', 400);
    }
  }
}
