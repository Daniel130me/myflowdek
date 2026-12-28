import { db } from '@/server/db/client';
import { audit } from '@/server/audit/log';

/**
 * "Export my data": one JSON file with the person's own data — their
 * account, memberships, the work assigned to or created by them, what they
 * wrote, their time records, their Talent network activity and their
 * messages to support.
 *
 * Workspace content created by other people belongs to that workspace (its
 * owner can export it), so it isn't included. Secrets never are: no password
 * hash, two-step secret, tokens or full bank account numbers.
 *
 * Each list is capped so one export can't exhaust the server; the file says
 * when a list was cut.
 */

/** Most rows per list. Far above normal use; a list at the cap is marked as cut. */
export const EXPORT_LIST_LIMIT = 10_000;
/** Recent security events included (sign-ins and account changes). */
const SECURITY_EVENT_LIMIT = 500;
/** Version of the file's layout, for anyone parsing it later. */
const EXPORT_FORMAT_VERSION = 1;

function capped<T>(rows: T[]) {
  return { items: rows, truncated: rows.length >= EXPORT_LIST_LIMIT };
}

export async function buildDataExport(userId: string) {
  const take = EXPORT_LIST_LIMIT;
  const taskSelect = {
    id: true, name: true, description: true, status: true, priority: true, startDate: true, dueDate: true,
    progress: true, completedAt: true, createdAt: true, project: { select: { name: true } },
  } as const;

  const [account, workspaces, projects, tasksAssigned, tasksCreated, comments, timeLogs, timesheets, files, profile, clientContracts, supportMessages, securityEvents] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true, name: true, email: true, jobTitle: true, timezone: true, accountFocus: true, createdAt: true,
        emailVerifiedAt: true, onboardedAt: true, checkInsEnabled: true, emailTalentUpdates: true, emailApprovalReminders: true,
        twoFactorEnabledAt: true, googleSubject: true,
      },
    }),
    db.workspaceMember.findMany({ where: { userId }, select: { role: true, joinedAt: true, workspace: { select: { name: true } } } }),
    db.projectMember.findMany({ where: { userId }, select: { role: true, project: { select: { name: true, workspace: { select: { name: true } } } } } }),
    db.task.findMany({ where: { assigneeId: userId }, select: taskSelect, orderBy: { createdAt: 'asc' }, take }),
    db.task.findMany({ where: { createdById: userId }, select: taskSelect, orderBy: { createdAt: 'asc' }, take }),
    db.comment.findMany({ where: { authorId: userId }, select: { text: true, createdAt: true, editedAt: true, task: { select: { name: true } } }, orderBy: { createdAt: 'asc' }, take }),
    db.timeLog.findMany({ where: { userId }, select: { minutes: true, note: true, loggedAt: true, task: { select: { name: true } } }, orderBy: { loggedAt: 'asc' }, take }),
    db.timesheetEntry.findMany({ where: { userId }, select: { date: true, hours: true, note: true, submitted: true, approved: true }, orderBy: { date: 'asc' }, take }),
    db.file.findMany({ where: { uploadedById: userId }, select: { name: true, mimeType: true, size: true, providerWebUrl: true, uploadedAt: true }, orderBy: { uploadedAt: 'asc' }, take }),
    db.professionalProfile.findUnique({
      where: { userId },
      select: {
        slug: true, professionalTitle: true, bio: true, yearsOfExperience: true, location: true, timezone: true,
        remotePreference: true, rateType: true, minimumRate: true, maximumRate: true, currency: true, status: true, visibility: true,
        skills: { select: { skill: { select: { name: true } } } },
        portfolioItems: { select: { title: true, description: true, url: true } },
        // Masked number only; the full number never leaves the server.
        paymentAccounts: { select: { bankName: true, accountNumberMasked: true, currency: true } },
        engagements: { select: { title: true, status: true, agreedPrice: true, currency: true, startDate: true, deadline: true, completedAt: true } },
        payouts: { select: { amount: true, currency: true, status: true, transferredAt: true, createdAt: true } },
      },
    }),
    db.engagement.findMany({ where: { clientUserId: userId }, select: { title: true, status: true, agreedPrice: true, currency: true, startDate: true, deadline: true, completedAt: true }, take }),
    db.supportMessage.findMany({ where: { userId }, select: { kind: true, message: true, createdAt: true } }),
    db.auditLog.findMany({ where: { userId }, select: { action: true, ip: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: SECURITY_EVENT_LIMIT }),
  ]);

  const { googleSubject, twoFactorEnabledAt, ...accountFields } = account;
  await audit({ userId, action: 'data_exported' });

  return {
    format: 'swifter-manager-personal-data',
    version: EXPORT_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    account: { ...accountFields, signInWithGoogle: googleSubject !== null, twoStepSignIn: twoFactorEnabledAt !== null },
    workspaces: workspaces.map((membership) => ({ workspace: membership.workspace.name, role: membership.role, joinedAt: membership.joinedAt })),
    projects: projects.map((membership) => ({ project: membership.project.name, workspace: membership.project.workspace.name, role: membership.role })),
    tasksAssignedToYou: capped(tasksAssigned.map(({ project, ...task }) => ({ ...task, project: project.name }))),
    tasksYouCreated: capped(tasksCreated.map(({ project, ...task }) => ({ ...task, project: project.name }))),
    commentsYouWrote: capped(comments.map(({ task, ...comment }) => ({ ...comment, task: task.name }))),
    timeYouLogged: capped(timeLogs.map(({ task, ...log }) => ({ ...log, task: task.name }))),
    timesheets: capped(timesheets),
    filesYouAdded: capped(files),
    freelancerProfile: profile
      ? { ...profile, skills: profile.skills.map(({ skill }) => skill.name) }
      : null,
    contractsAsClient: capped(clientContracts),
    messagesToSupport: supportMessages,
    recentSecurityEvents: securityEvents,
  };
}
