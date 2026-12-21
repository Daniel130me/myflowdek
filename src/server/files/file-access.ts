import type { FileVisibility, Prisma, ProjectRole } from '@prisma/client';
import { z } from 'zod';

import { audit } from '@/server/audit/log';
import { AuthError, requireProjectCapability } from '@/server/auth/authorization';
import { PROJECT_PERMISSIONS } from '@/server/auth/capabilities';
import { db } from '@/server/db/client';

/**
 * Per-file access.
 *
 * A file is either visible to the whole project (PROJECT, the default) or
 * RESTRICTED. A restricted file is visible only to:
 *   - its uploader,
 *   - project members whose role has MANAGE_FILE_ACCESS (owners, admins),
 *   - members listed in FileAccess for that file.
 * Being a project member is always required first, so a grant left behind
 * after someone leaves the project gives them nothing.
 *
 * Every read path (file list, content, download, comment attachments,
 * search, task links, provider sharing) goes through `fileVisibleToUserWhere`
 * or `requireFileAccess`, so the rule lives in one place.
 */

/** Most members a single file can be restricted to; keeps one request bounded. */
export const MAX_FILE_ACCESS_MEMBERS = 100;

export const updateFileAccessSchema = z.object({
  visibility: z.enum(['PROJECT', 'RESTRICTED']),
  memberIds: z.array(z.string().min(1)).max(MAX_FILE_ACCESS_MEMBERS).default([]),
});

export type UpdateFileAccessInput = z.infer<typeof updateFileAccessSchema>;

function isFileManagerRole(role: ProjectRole): boolean {
  return PROJECT_PERMISSIONS.MANAGE_FILE_ACCESS.includes(role);
}

/**
 * Prisma filter for files the user may see. It doesn't depend on the
 * caller's role, so it works in cross-project queries (search) as well as
 * single-project lists, in one query. Use it inside `AND: [...]` so it never
 * replaces another OR in the same filter. It does not check project membership:
 * callers combine it with their own membership filter.
 */
export function fileVisibleToUserWhere(userId: string): Prisma.FileWhereInput {
  return {
    OR: [
      { visibility: 'PROJECT' },
      { uploadedById: userId },
      { accessGrants: { some: { userId } } },
      { project: { members: { some: { userId, role: { in: PROJECT_PERMISSIONS.MANAGE_FILE_ACCESS } } } } },
    ],
  };
}

/** True when this member may change who can see the file. */
export function canManageFileAccess(file: { uploadedById: string | null }, userId: string, role: ProjectRole): boolean {
  return file.uploadedById === userId || isFileManagerRole(role);
}

/**
 * Load a file and check the caller may see it. Throws 404 (not 403) when they
 * can't, so a restricted file's existence isn't revealed. Returns the file's
 * project id, uploader and the caller's project membership.
 */
export async function requireFileAccess(userId: string, fileId: string) {
  const file = await db.file.findUnique({
    where: { id: fileId },
    select: {
      id: true,
      projectId: true,
      uploadedById: true,
      visibility: true,
      accessGrants: { where: { userId }, select: { userId: true } },
    },
  });
  if (!file) throw new AuthError('File not found', 404);

  const membership = await requireProjectCapability(userId, file.projectId, 'VIEW_PROJECT');
  const canSee =
    file.visibility === 'PROJECT' ||
    file.accessGrants.length > 0 ||
    canManageFileAccess(file, userId, membership.role);
  if (!canSee) throw new AuthError('File not found', 404);

  return { file, membership };
}

/** Current access settings, for the access dialog. */
export async function getFileAccess(userId: string, fileId: string) {
  const { file, membership } = await requireFileAccess(userId, fileId);
  const grants = await db.fileAccess.findMany({ where: { fileId }, select: { userId: true } });
  return {
    visibility: file.visibility as FileVisibility,
    memberIds: grants.map(grant => grant.userId),
    canManage: canManageFileAccess(file, userId, membership.role),
  };
}

/**
 * Set who can see a file. Only the uploader or a file manager may do this.
 * With PROJECT visibility the grant list is cleared, so switching back to
 * restricted later starts from an empty list rather than an old one.
 */
export async function updateFileAccess(userId: string, fileId: string, input: UpdateFileAccessInput) {
  const { file, membership } = await requireFileAccess(userId, fileId);
  if (!canManageFileAccess(file, userId, membership.role)) {
    throw new AuthError('Only the person who added this file or a project admin can change who sees it', 403);
  }

  // The uploader and managers always see the file, so they never need a grant.
  const memberIds = input.visibility === 'RESTRICTED'
    ? Array.from(new Set(input.memberIds)).filter(id => id !== file.uploadedById)
    : [];

  if (memberIds.length > 0) {
    const members = await db.projectMember.findMany({
      where: { projectId: file.projectId, userId: { in: memberIds } },
      select: { userId: true },
    });
    if (members.length !== memberIds.length) {
      throw new AuthError('Files can only be shared with members of this project', 400);
    }
  }

  await db.$transaction([
    db.file.update({ where: { id: fileId }, data: { visibility: input.visibility } }),
    db.fileAccess.deleteMany({ where: { fileId } }),
    ...(memberIds.length > 0
      ? [db.fileAccess.createMany({ data: memberIds.map(memberId => ({ fileId, userId: memberId, grantedById: userId })) })]
      : []),
  ]);

  await audit({
    userId,
    action: 'file_access_updated',
    meta: { fileId, projectId: file.projectId, visibility: input.visibility, memberCount: memberIds.length },
  });

  return { visibility: input.visibility, memberIds, canManage: true };
}
