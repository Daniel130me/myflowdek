import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/server/auth/authorization';
import { db } from '@/server/db/client';
import { apiError } from '@/server/http/responses';
import { twoFactorStatus } from '@/server/auth/two-factor/two-factor.service';

/**
 * GET /api/users/me/security — what the Account & security settings show:
 * email (and one waiting to be confirmed), whether there is a password or a
 * linked Google account, two-step sign-in, and email preferences.
 */
export async function GET() {
  try {
    const user = await requireAuthenticatedUser();
    const [account, twoFactor] = await Promise.all([
      db.user.findUniqueOrThrow({
        where: { id: user.id },
        select: {
          email: true, pendingEmail: true, passwordHash: true, googleSubject: true,
          emailTalentUpdates: true, emailApprovalReminders: true, checkInsEnabled: true,
        },
      }),
      twoFactorStatus(user.id),
    ]);
    return NextResponse.json({
      email: account.email,
      pendingEmail: account.pendingEmail,
      hasPassword: account.passwordHash !== null,
      googleLinked: account.googleSubject !== null,
      twoFactor,
      emailPreferences: {
        talent: account.emailTalentUpdates,
        approvals: account.emailApprovalReminders,
        checkIns: account.checkInsEnabled,
      },
    });
  } catch (error) {
    return apiError(error, 'GET /api/users/me/security');
  }
}
