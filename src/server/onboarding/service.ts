import { db } from '@/server/db/client';
import type { Prisma } from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { AuthError } from '@/server/auth/authorization';
import { sendInvitationEmail } from '@/server/email/service';
import { hashToken } from '@/server/invitations/service';

/** Input shape for the onboarding payload (matches the client OnboardingData). */
export interface OnboardingInput {
  name?: string;
  jobTitle?: string;
  avatarColor?: string;
  projectName?: string;
  projectColor?: string;
  projectDesc?: string;
  invitedMembers?: string[];
  preferences?: {
    defaultView?: string;
    enableNotifications?: boolean;
    theme?: 'light' | 'dark' | 'system';
  };
}

/** Invitation TTL in hours (same as the invitation system). */
const ONBOARDING_INVITATION_TTL_HOURS = 24;
const ONBOARDING_TRANSACTION_MAX_WAIT_MS = 10_000;
const ONBOARDING_TRANSACTION_TIMEOUT_MS = 20_000;

/**
 * Slugify a workspace name into a URL-safe slug.
 * "My Team Workspace" -> "my-team-workspace".
 */
function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50) || 'workspace';
}

/** Ensure slug uniqueness by appending a short suffix if needed. */
async function uniqueSlug(
  tx: Prisma.TransactionClient,
  base: string,
  userId: string,
): Promise<string> {
  const candidate = `${base}-${userId.slice(-4)}`;
  const existing = await tx.workspace.findUnique({
    where: { slug: candidate },
    select: { id: true },
  });
  if (!existing) return candidate;
  return `${candidate}-${Date.now().toString(36).slice(-4)}`;
}

/** Preferences stored for the owner of a new workspace. */
interface WorkspacePreferenceInput {
  defaultView?: string;
  enableNotifications?: boolean;
  theme?: 'light' | 'dark' | 'system';
}

/**
 * Create a workspace named after its owner, the OWNER membership and the
 * owner's preferences, inside the caller's transaction.
 *
 * Shared by team onboarding and by a freelancer starting a team workspace
 * later, so both produce exactly the same workspace shape.
 */
export async function createOwnedWorkspace(
  tx: Prisma.TransactionClient,
  userId: string,
  ownerName: string,
  preferences: WorkspacePreferenceInput = {},
) {
  // Named after the person, not their first project: naming it after the
  // project made Settings show the project name as the workspace name.
  const workspaceName = `${ownerName}'s Workspace`;
  const slug = await uniqueSlug(tx, slugify(workspaceName), userId);

  const workspace = await tx.workspace.create({
    data: { name: workspaceName, slug },
  });
  await tx.workspaceMember.create({
    data: { workspaceId: workspace.id, userId, role: 'OWNER' },
  });
  // Persist preferences (do not silently discard user config).
  await tx.workspacePreference.create({
    data: {
      workspaceId: workspace.id,
      userId,
      defaultView: preferences.defaultView ?? null,
      enableNotifications: preferences.enableNotifications ?? true,
      theme: preferences.theme ?? null,
    },
  });
  return workspace;
}

/** Generate a cryptographically random invitation token. */
function generateToken(): string {
  return randomBytes(24).toString('hex');
}

/**
 * Onboarding payload validation. Caps every free-text field (a 100KB name
 * used to sail straight into the DB), email-validates invitations (garbage
 * rows used to be created, each triggering an SMTP send), bounds the
 * invitation count (500 invites in one call), and enum-checks the
 * preference fields that feed Prisma enums directly.
 */
const onboardingSchema = z.object({
  name: z.string().trim().max(80, 'Name is too long').optional(),
  jobTitle: z.string().trim().max(80, 'Job title is too long').optional(),
  avatarColor: z.string().trim().max(32, 'Invalid avatar colour').optional(),
  projectName: z.string().trim().max(120, 'Project name is too long').optional(),
  projectColor: z.string().trim().max(32, 'Invalid project colour').optional(),
  projectDesc: z.string().trim().max(500, 'Project description is too long').optional(),
  invitedMembers: z
    .array(z.string().trim().email('One of the invited emails is invalid').toLowerCase())
    .max(20, 'At most 20 members can be invited during onboarding')
    .optional(),
  preferences: z
    .object({
      defaultView: z.enum(['dashboard', 'board', 'sheet', 'calendar', 'reports', 'timeline']).optional(),
      enableNotifications: z.boolean().optional(),
      theme: z.enum(['light', 'dark', 'system']).optional(),
    })
    .optional(),
});

/**
 * Complete onboarding for a user in a single database transaction.
 *
 * Creates:
 *   1. A Workspace (tenant boundary)
 *   2. A WorkspaceMember row with OWNER role
 *   3. The first project (if a name was supplied), with a ProjectMember OWNER row
 *   4. WorkspacePreference (defaultView, enableNotifications, theme)
 *   5. Invitation records for each invited member email
 *   6. Sets User.onboardedAt = now() (server-side source of truth)
 *
 * Idempotency: if the user is already onboarded (onboardedAt is set), the
 * transaction is rejected with a 409 error. This check happens INSIDE the
 * transaction to prevent race conditions.
 *
 * All-or-nothing: if any step fails the transaction rolls back.
 */
export async function completeOnboarding(userId: string, input: OnboardingInput) {
  const result = await db.$transaction(async (tx) => {
    // Atomically claim onboarding. PostgreSQL locks this user row until the
    // transaction commits; a concurrent submission then matches zero rows.
    // Any subsequent failure rolls back the claim along with the workspace.
    // Freelancers have their own setup (no workspace); they switch focus
    // first if they decide to run a team instead.
    const claim = await tx.user.updateMany({
      where: { id: userId, onboardedAt: null, status: 'ACTIVE', accountFocus: 'TEAM' },
      data: { onboardedAt: new Date() },
    });
    if (claim.count === 0) {
      throw new AuthError('Account is inactive, already onboarded, or set up for freelance work', 409);
    }
    const user = await tx.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, name: true, email: true },
    });

    // 1–2. Workspace (tenant) + OWNER membership + preferences (step 4).
    // A profile name from step 1 of the wizard takes priority.
    const ownerName = input.name?.trim() || user.name || user.email;
    const workspace = await createOwnedWorkspace(tx, userId, ownerName, input.preferences);

    // 3. Create the first project if a name was supplied.
    let project: { id: string; name: string } | null = null;
    if (input.projectName?.trim()) {
      project = await tx.project.create({
        data: {
          name: input.projectName.trim(),
          description: input.projectDesc?.trim() || null,
          color: input.projectColor || '#FE8029',
          ownerId: userId,
          workspaceId: workspace.id,
        },
        select: { id: true, name: true },
      });

      await tx.projectMember.create({
        data: { projectId: project.id, userId, role: 'OWNER', isFavorite: true },
      });
    }

    // A separate practice project never modifies the user's named project.
    // The onboarding claim above ensures it is seeded exactly once.
    const date = (offset: number) => { const d = new Date(); d.setUTCHours(0,0,0,0); d.setUTCDate(d.getUTCDate()+offset); return d; };
    const sample = await tx.project.create({ data: { name: 'Sample project — Website launch', description: 'Practice project. Explore the views, edit the tasks or delete this project whenever you like.', color: '#0891B2', ownerId: userId, workspaceId: workspace.id, startDate: date(-3), endDate: date(14) }, select: { id: true, name: true } });
    await tx.projectMember.create({ data: { projectId: sample.id, userId, role: 'OWNER' } });
    const examples = [
      { name: 'Define launch goals', status: 'done', priority: 'medium', progress: 100, from: -3, to: -1 },
      { name: 'Design the homepage', status: 'in_progress', priority: 'high', progress: 50, from: -1, to: 3 },
      { name: 'Review content and copy', status: 'review', priority: 'medium', progress: 75, from: 0, to: 4 },
      { name: 'Test on mobile devices', status: 'backlog', priority: 'high', progress: 0, from: 4, to: 8 },
      { name: 'Launch website', status: 'backlog', priority: 'urgent', progress: 0, from: 9, to: 9 },
    ] as const;
    const planSection = await tx.section.create({ data: { projectId: sample.id, name: 'Planning and design', position: 0 } });
    const launchSection = await tx.section.create({ data: { projectId: sample.id, name: 'Testing and launch', position: 1 } });
    const ids = examples.map(() => randomUUID());
    await tx.task.createMany({ data: examples.map((task, index) => ({ id: ids[index], projectId: sample.id, name: task.name, description: 'Example task for learning how Swifter Manager works.', status: task.status, priority: task.priority, progress: task.progress, startDate: date(task.from), dueDate: date(task.to), duration: task.to - task.from + 1, sortOrder: index, isMilestone: index === 4, completedAt: task.status === 'done' ? date(task.to) : null, sectionId: index < 3 ? planSection.id : launchSection.id, createdById: userId, assigneeId: userId })) });
    await tx.taskDependency.createMany({ data: [[1,0],[3,1],[3,2],[4,3]].map(([task, dependency]) => ({ taskId: ids[task], dependsOnId: ids[dependency] })) });
    if (!project) project = sample;

    // 5. Create invitation records for invited members.
    const invitations: Array<{ email: string; rawToken: string; hashedToken: string }> = [];
    if (input.invitedMembers && input.invitedMembers.length > 0) {
      const expiresAt = new Date(Date.now() + ONBOARDING_INVITATION_TTL_HOURS * 60 * 60 * 1000);

      for (const email of input.invitedMembers) {
        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail) continue;

        const rawToken = generateToken();
        const hashedToken = hashToken(rawToken);
        invitations.push({ email: cleanEmail, rawToken, hashedToken });
      }

      if (invitations.length > 0) {
        await tx.invitation.createMany({
          data: invitations.map(({ email, hashedToken }) => ({
            workspaceId: workspace.id,
            email,
            role: 'MEMBER',
            token: hashedToken,
            status: 'PENDING',
            invitedById: userId,
            expiresAt,
          })),
        });
      }
    }

    // 6. Persist profile fields. The onboarding timestamp was claimed above.
    await tx.user.update({
      where: { id: userId },
      data: {
        ...(input.name?.trim() ? { name: input.name.trim() } : {}),
        ...(input.jobTitle?.trim() ? { jobTitle: input.jobTitle.trim() } : {}),
        ...(input.avatarColor?.trim() ? { avatarColor: input.avatarColor.trim() } : {}),
      },
    });

    return { workspace, project, invitations };
  }, {
    maxWait: ONBOARDING_TRANSACTION_MAX_WAIT_MS,
    timeout: ONBOARDING_TRANSACTION_TIMEOUT_MS,
  });

  // Email is an external side effect and must never keep a database transaction
  // open. The invitation rows are committed before delivery is attempted.
  const { APP_BASE_URL } = await import('@/server/email/constants');
  for (const invitation of result.invitations) {
    sendInvitationEmail(
      invitation.email,
      invitation.rawToken,
      result.workspace.name,
      APP_BASE_URL,
    ).catch((error) => {
      console.error('[onboarding] invitation email failed for', invitation.email, error);
    });
  }

  return { workspace: result.workspace, project: result.project };
}

/** Type guard for parsing the onboarding request body. Throws on invalid shape. */
export function parseOnboardingInput(body: unknown): OnboardingInput {
  const parsed = onboardingSchema.safeParse(body);
  if (!parsed.success) {
    // 400 with the first validation message — a hand-rolled typeof chain used
    // to throw raw Error -> 500, let garbage emails through into invitation
    // rows, and blindly cast theme into a Prisma enum crash (audit Table 7.1).
    throw new AuthError(parsed.error.issues[0]?.message ?? 'Invalid onboarding payload', 400);
  }
  return parsed.data;
}
