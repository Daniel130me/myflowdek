import { z } from 'zod';
import { db } from '@/server/db/client';

/**
 * Workspace activity log for owners and admins: who did what, newest first.
 *
 * It merges two existing records rather than keeping a third:
 *   - task activity in the workspace's projects (ActivityEntry), and
 *   - membership and workspace events from the audit log that carry the
 *     workspace's id (invitations, role changes, removals, ownership
 *     transfers, renames).
 * Pages go back in time with `before` (the oldest timestamp already shown).
 * `before` is inclusive, so an item from the other source with the very same
 * timestamp is never skipped; the page may repeat the boundary item, which
 * the client drops by id.
 */

export const ACTIVITY_PAGE_SIZE = 50;

export const activityQuerySchema = z.object({
  before: z.string().datetime().optional(),
  /** Only one person's actions. */
  actorId: z.string().min(1).max(64).optional(),
});

export interface WorkspaceActivityItem {
  id: string;
  at: string;
  actor: { id: string; name: string } | null;
  /** A sentence after the actor's name, e.g. "invited ada@example.com as Member". */
  summary: string;
  project: { id: string; name: string } | null;
  task: { id: string; name: string } | null;
}

/** Audit actions that belong in a workspace log, and how each reads. */
const WORKSPACE_EVENTS: Record<string, (meta: AuditMeta, target: string) => string> = {
  invitation_created: (meta) => `invited ${meta.email ?? 'someone'}${meta.role ? ` as ${roleLabel(meta.role)}` : ''}`,
  invitation_resent: () => 'resent an invitation',
  invitation_accepted: () => 'joined the workspace',
  invitation_declined: () => 'declined an invitation',
  workspace_member_role_changed: (meta, target) => `made ${target} ${meta.role ? roleLabel(meta.role) : 'a member'}`,
  workspace_member_removed: (_meta, target) => `removed ${target} from the workspace`,
  workspace_member_left: () => 'left the workspace',
  workspace_ownership_transferred: (_meta, target) => `made ${target} the owner`,
  workspace_renamed: (meta) => `renamed the workspace to "${meta.name ?? ''}"`,
  team_workspace_started: () => 'created the workspace',
};

interface AuditMeta {
  workspaceId?: string;
  email?: string;
  role?: string;
  name?: string;
  targetUserId?: string;
}

function roleLabel(role: string): string {
  return role.charAt(0) + role.slice(1).toLowerCase();
}

function displayName(user: { name: string | null; email: string } | null | undefined): string {
  return user?.name ?? user?.email ?? 'Someone';
}

export async function listWorkspaceActivity(
  workspaceId: string,
  options: z.infer<typeof activityQuerySchema> = {},
): Promise<{ items: WorkspaceActivityItem[]; nextBefore: string | null }> {
  const before = options.before ? new Date(options.before) : undefined;
  const take = ACTIVITY_PAGE_SIZE;

  const [taskEvents, auditEvents] = await Promise.all([
    db.activityEntry.findMany({
      where: {
        project: { workspaceId },
        ...(before ? { createdAt: { lte: before } } : {}),
        ...(options.actorId ? { authorId: options.actorId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
      select: {
        id: true, description: true, createdAt: true,
        author: { select: { id: true, name: true, email: true } },
        project: { select: { id: true, name: true } },
        task: { select: { id: true, name: true } },
      },
    }),
    db.auditLog.findMany({
      where: {
        action: { in: Object.keys(WORKSPACE_EVENTS) },
        meta: { path: ['workspaceId'], equals: workspaceId },
        ...(before ? { createdAt: { lte: before } } : {}),
        ...(options.actorId ? { userId: options.actorId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
      select: { id: true, action: true, meta: true, createdAt: true, user: { select: { id: true, name: true, email: true } } },
    }),
  ]);

  // People named in audit events (role changes, removals), in one query.
  const targetIds = [...new Set(auditEvents.map((event) => (event.meta as AuditMeta | null)?.targetUserId).filter((id): id is string => Boolean(id)))];
  const targets = targetIds.length > 0
    ? new Map((await db.user.findMany({ where: { id: { in: targetIds } }, select: { id: true, name: true, email: true } })).map((user) => [user.id, displayName(user)]))
    : new Map<string, string>();

  const items: WorkspaceActivityItem[] = [
    ...taskEvents.map((event) => ({
      id: `task:${event.id}`,
      at: event.createdAt.toISOString(),
      actor: event.author ? { id: event.author.id, name: displayName(event.author) } : null,
      summary: event.description,
      project: event.project,
      task: event.task,
    })),
    ...auditEvents.map((event) => {
      const meta = (event.meta ?? {}) as AuditMeta;
      const target = meta.targetUserId ? targets.get(meta.targetUserId) ?? 'a former member' : '';
      return {
        id: `audit:${event.id}`,
        at: event.createdAt.toISOString(),
        actor: event.user ? { id: event.user.id, name: displayName(event.user) } : null,
        summary: WORKSPACE_EVENTS[event.action](meta, target),
        project: null,
        task: null,
      };
    }),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, take);

  // A full page means there may be more; continue from the oldest shown.
  const nextBefore = items.length === take ? items[items.length - 1].at : null;
  return { items, nextBefore };
}
