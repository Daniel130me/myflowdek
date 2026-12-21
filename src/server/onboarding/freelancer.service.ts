import { db } from '@/server/db/client';
import { AuthError } from '@/server/auth/authorization';
import { audit } from '@/server/audit/log';
import { DEFAULT_JOB_TITLE, FREELANCER_JOB_TITLE } from '@/lib/auth.constants';
import type { AccountFocus } from '@/shared/account/account-focus';
import { createOwnedWorkspace } from './service';

/**
 * Freelancer-first onboarding.
 *
 * Freelancers never need a workspace: their setup is a professional profile,
 * saved through the existing talent profile endpoints step by step. These
 * functions cover the account-level parts that are not profile fields:
 * switching between the team and freelancer paths before setup is done,
 * marking a freelancer as set up, and letting a freelancer start a team
 * workspace later.
 */

/** Transaction limits matching team onboarding (remote database round trips). */
const TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 20_000 } as const;

/**
 * Change what the person signed up to do. Only allowed before onboarding
 * finishes: afterwards a freelancer starts a workspace instead (see
 * startTeamWorkspace), which keeps their profile, contracts and pay intact.
 */
export async function changeAccountFocusBeforeOnboarding(userId: string, focus: AccountFocus) {
  const updated = await db.user.updateMany({
    where: { id: userId, onboardedAt: null, status: 'ACTIVE' },
    data: { accountFocus: focus },
  });
  if (updated.count === 0) {
    throw new AuthError('Your account is already set up, so this choice can no longer change here.', 409);
  }
  // Swap the starting display title too, but only if they never changed it.
  const [from, to] = focus === 'FREELANCE'
    ? [DEFAULT_JOB_TITLE, FREELANCER_JOB_TITLE]
    : [FREELANCER_JOB_TITLE, DEFAULT_JOB_TITLE];
  await db.user.updateMany({ where: { id: userId, jobTitle: from }, data: { jobTitle: to } });
  await audit({ userId, action: 'account_focus_changed', meta: { accountFocus: focus } });
  return { accountFocus: focus };
}

/**
 * Mark a freelancer as set up. The profile itself is optional at this point:
 * "Finish later" lands them on their home, which keeps nudging them to finish
 * and publish it. Idempotent for the client: a second call reports 409.
 */
export async function completeFreelancerOnboarding(userId: string) {
  const claimed = await db.user.updateMany({
    where: { id: userId, onboardedAt: null, status: 'ACTIVE', accountFocus: 'FREELANCE' },
    data: { onboardedAt: new Date() },
  });
  if (claimed.count === 0) {
    throw new AuthError('Your account is already set up, or it is set up for a team.', 409);
  }
  await audit({ userId, action: 'freelancer_onboarding_completed' });
  return { ok: true };
}

/**
 * A set-up freelancer who now wants to run their own projects: create their
 * workspace and switch their home and navigation to the team view, in one
 * transaction so they never end up with one without the other.
 *
 * Their professional profile, invitations and contracts are untouched; the
 * team view keeps a link to their freelance work.
 */
export async function startTeamWorkspace(userId: string) {
  const workspace = await db.$transaction(async (tx) => {
    const switched = await tx.user.updateMany({
      where: { id: userId, status: 'ACTIVE', accountFocus: 'FREELANCE', onboardedAt: { not: null } },
      data: { accountFocus: 'TEAM' },
    });
    if (switched.count === 0) {
      throw new AuthError('Only a set-up freelancer account can start a team workspace here.', 409);
    }
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, email: true } });
    return createOwnedWorkspace(tx, userId, user.name?.trim() || user.email);
  }, TRANSACTION_OPTIONS);

  await audit({ userId, action: 'team_workspace_started', meta: { workspaceId: workspace.id } });
  return { workspaceId: workspace.id };
}
