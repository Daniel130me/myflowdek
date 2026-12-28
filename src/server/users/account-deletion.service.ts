import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { db } from '@/server/db/client';
import { audit } from '@/server/audit/log';
import { AuthError } from '@/server/auth/authorization';
import { HELD_PAYMENT_STATES } from '@/server/talent/payment.service';
import { routes } from '@/shared/navigation/routes';

/**
 * "Delete my account".
 *
 * The account is anonymised rather than removed row by row: tasks, comments
 * and contracts other people rely on stay, credited to "Deleted user", while
 * everything that identifies the person (name, email, password, Google link,
 * two-step secret, bank details, connected drives, devices, notices) is
 * removed. This is the usual approach (and what the privacy policy states:
 * "remove or de-identify"), and it never breaks another team's history.
 *
 * Before anything happens, these must be settled, because deleting would
 * leave other people stuck:
 *   - workspaces they own that have other members (transfer or remove them),
 *   - Talent contracts that are still open, money still held, or payouts
 *     still on the way.
 * Workspaces they own alone are deleted with the account. Projects they own
 * inside someone else's workspace pass to that workspace's owner.
 */

/** Typed by the person to confirm; avoids deleting by a stray click. */
export const DELETE_CONFIRMATION_WORD = 'DELETE';
/** Domain that can never receive mail (RFC 2606), for the anonymised email. */
const DELETED_EMAIL_DOMAIN = 'deleted.invalid';
const DELETED_NAME = 'Deleted user';
/** Contracts in these states are finished and don't block deletion. */
const FINISHED_ENGAGEMENT_STATES = ['COMPLETED', 'CANCELLED'] as const;
const PAYOUT_IN_FLIGHT_STATES = ['PENDING', 'PROCESSING'] as const;
/** Deleting a workspace cascades through its projects; allow more than Prisma's 5s default. */
const DELETE_TRANSACTION_TIMEOUT_MS = 30_000;

export const deleteAccountSchema = z.object({
  password: z.string().max(200).optional(),
  code: z.string().trim().max(32).optional(),
  confirm: z.literal(DELETE_CONFIRMATION_WORD, { message: `Type ${DELETE_CONFIRMATION_WORD} to confirm.` }),
});

export interface DeletionBlocker {
  message: string;
  /** In-app page where it can be settled. */
  link: string;
}

export interface DeletionPreview {
  blockers: DeletionBlocker[];
  /** Workspaces they own alone, deleted with the account. */
  workspacesToDelete: Array<{ id: string; name: string }>;
  /** Projects they own in others' workspaces, handed to the workspace owner. */
  projectsToHandOver: Array<{ id: string; name: string; workspaceName: string; newOwnerName: string }>;
}

type Reader = Prisma.TransactionClient | typeof db;

/** Everything the confirmation screen shows, and the checks the delete repeats. */
export async function deletionPreview(userId: string, reader: Reader = db): Promise<DeletionPreview> {
  const [ownedWorkspaces, openEngagements, heldPayments, payoutsInFlight, ownedProjects] = await Promise.all([
    reader.workspaceMember.findMany({
      where: { userId, role: 'OWNER' },
      select: { workspace: { select: { id: true, name: true, _count: { select: { members: true } } } } },
    }),
    reader.engagement.count({
      where: {
        OR: [{ clientUserId: userId }, { professionalProfile: { userId } }],
        status: { notIn: [...FINISHED_ENGAGEMENT_STATES] },
      },
    }),
    reader.engagementPayment.count({
      where: {
        state: { in: [...HELD_PAYMENT_STATES] },
        engagement: { OR: [{ clientUserId: userId }, { professionalProfile: { userId } }] },
      },
    }),
    reader.professionalPayout.count({ where: { status: { in: [...PAYOUT_IN_FLIGHT_STATES] }, professionalProfile: { userId } } }),
    reader.project.findMany({
      where: { ownerId: userId },
      select: {
        id: true, name: true,
        workspace: {
          select: {
            id: true, name: true,
            members: { where: { role: 'OWNER' }, select: { userId: true, user: { select: { name: true, email: true } } } },
          },
        },
      },
    }),
  ]);

  const blockers: DeletionBlocker[] = [];
  const shared = ownedWorkspaces.filter(({ workspace }) => workspace._count.members > 1);
  for (const { workspace } of shared) {
    blockers.push({
      message: `You own the workspace "${workspace.name}", which has other members. Make someone else the owner, or remove the other members, first.`,
      link: routes.settings(),
    });
  }
  if (openEngagements > 0) {
    blockers.push({ message: `You have ${openEngagements} Talent contract${openEngagements === 1 ? '' : 's'} still open. Finish or cancel ${openEngagements === 1 ? 'it' : 'them'} first.`, link: routes.talentEngagements() });
  }
  if (heldPayments > 0) {
    blockers.push({ message: 'Money is still held on one of your contracts. It must be released or refunded first.', link: routes.talentEngagements() });
  }
  if (payoutsInFlight > 0) {
    blockers.push({ message: 'A payout to your bank is still on its way. Wait for it to arrive first.', link: routes.freelancerHome() });
  }

  const soloWorkspaceIds = new Set(ownedWorkspaces.filter(({ workspace }) => workspace._count.members <= 1).map(({ workspace }) => workspace.id));
  const projectsToHandOver = ownedProjects
    .filter((project) => !soloWorkspaceIds.has(project.workspace.id))
    .flatMap((project) => {
      const owner = project.workspace.members.find((member) => member.userId !== userId);
      // A workspace they own with others is already a blocker above.
      if (!owner) return [];
      return [{ id: project.id, name: project.name, workspaceName: project.workspace.name, newOwnerName: owner.user.name ?? owner.user.email }];
    });

  return {
    blockers,
    workspacesToDelete: ownedWorkspaces
      .filter(({ workspace }) => soloWorkspaceIds.has(workspace.id))
      .map(({ workspace }) => ({ id: workspace.id, name: workspace.name })),
    projectsToHandOver,
  };
}

/**
 * Delete (anonymise) the account. The caller has confirmed the person's
 * identity. The checks run again inside the transaction so nothing that
 * changed since the preview slips through.
 */
export async function deleteAccount(userId: string): Promise<void> {
  const now = new Date();
  await db.$transaction(async (tx) => {
    const preview = await deletionPreview(userId, tx);
    if (preview.blockers.length > 0) throw new AuthError(preview.blockers[0].message, 409);

    // Hand over projects in others' workspaces to that workspace's owner.
    for (const project of await tx.project.findMany({
      where: { ownerId: userId, workspace: { members: { some: { role: 'OWNER', userId: { not: userId } } } } },
      select: { id: true, workspace: { select: { members: { where: { role: 'OWNER' }, select: { userId: true } } } } },
    })) {
      const newOwnerId = project.workspace.members[0].userId;
      await tx.project.update({ where: { id: project.id }, data: { ownerId: newOwnerId } });
      await tx.projectMember.upsert({
        where: { projectId_userId: { projectId: project.id, userId: newOwnerId } },
        create: { projectId: project.id, userId: newOwnerId, role: 'OWNER' },
        update: { role: 'OWNER' },
      });
    }

    // Workspaces they own alone go with the account (projects cascade).
    if (preview.workspacesToDelete.length > 0) {
      await tx.workspace.deleteMany({ where: { id: { in: preview.workspacesToDelete.map((workspace) => workspace.id) } } });
    }

    // Leave every other workspace and project.
    await tx.projectMember.deleteMany({ where: { userId } });
    await tx.workspaceMember.deleteMany({ where: { userId } });

    // Personal data with no value to anyone else.
    await Promise.all([
      tx.storageConnection.deleteMany({ where: { userId } }),
      tx.pushSubscription.deleteMany({ where: { userId } }),
      tx.notification.deleteMany({ where: { userId } }),
      tx.savedFilter.deleteMany({ where: { userId } }),
      tx.verificationToken.deleteMany({ where: { userId } }),
      tx.twoFactorBackupCode.deleteMany({ where: { userId } }),
      tx.workspacePreference.deleteMany({ where: { userId } }),
      tx.taskFollower.deleteMany({ where: { userId } }),
      tx.activeUserDay.deleteMany({ where: { userId } }),
    ]);

    // Freelancer profile: kept for past contracts, but hidden and emptied; bank details removed.
    const profile = await tx.professionalProfile.findUnique({ where: { userId }, select: { id: true } });
    if (profile) {
      await tx.professionalPaymentAccount.deleteMany({ where: { professionalProfileId: profile.id } });
      await tx.portfolioItem.deleteMany({ where: { profileId: profile.id } });
      await tx.professionalProfile.update({
        where: { id: profile.id },
        data: {
          status: 'DRAFT', visibility: 'PRIVATE', professionalTitle: null, bio: null, location: null, timezone: null,
          yearsOfExperience: null, minimumRate: null, maximumRate: null,
        },
      });
    }

    await tx.user.update({
      where: { id: userId },
      data: {
        email: `deleted-${userId}@${DELETED_EMAIL_DOMAIN}`,
        name: DELETED_NAME,
        passwordHash: null,
        googleSubject: null,
        avatarUrl: null,
        jobTitle: null,
        pendingEmail: null,
        timezone: null,
        twoFactorSecret: null,
        twoFactorEnabledAt: null,
        twoFactorLastStep: null,
        checkInsEnabled: false,
        emailTalentUpdates: false,
        emailApprovalReminders: false,
        status: 'DELETED',
        deletedAt: now,
        // Ends every session at once.
        sessionVersion: { increment: 1 },
      },
    });
  }, { timeout: DELETE_TRANSACTION_TIMEOUT_MS });
  await audit({ userId, action: 'account_deleted', meta: { at: now.toISOString() } });
}
