import type { StorageProvider } from '@prisma/client';
import { db } from '@/server/db/client';
import { AuthError } from '@/server/auth/authorization';
import { z } from 'zod';
import { deleteFromConnection } from '@/server/storage/storage.service';
import { getFileProviderAdapter } from '@/server/storage/providers';
import { fileVisibleToUserWhere } from './file-access';

export const createFileSchema = z.object({
  name: z.string().trim().min(1, 'File name is required').max(255),
  size: z.number().int().nonnegative().optional(),
  taskId: z.string().optional().nullable(),
  url: z.string().url().optional().nullable(),
  thumbnailUrl: z.string().url().optional().nullable(),
});

export type CreateFileInput = z.infer<typeof createFileSchema>;

interface CreateProviderFileInput {
  name: string;
  size: number;
  mimeType: string;
  taskId?: string | null;
  storageProvider: StorageProvider;
  storageConnectionId: string;
  providerFileId: string;
  providerPath: string;
  providerWebUrl?: string;
}

const fileSelect = {
  id: true,
  projectId: true,
  taskId: true,
  name: true,
  size: true,
  mimeType: true,
  storageProvider: true,
  providerWebUrl: true,
  uploadedById: true,
  uploadedAt: true,
  url: true,
  thumbnailUrl: true,
  visibility: true,
  taskLinks: { select: { taskId: true } },
} as const;

/**
 * Refuse a task id that does not belong to the project.
 *
 * Every create path takes `taskId` from the request body while the caller's
 * permission is checked on the project in the URL, so without this check a
 * member of one project could attach files (and write activity) to a task
 * in another project.
 */
export async function assertTaskInProject(projectId: string, taskId: string | null | undefined): Promise<void> {
  if (!taskId) return;
  const task = await db.task.findFirst({ where: { id: taskId, projectId }, select: { id: true } });
  if (!task) throw new AuthError('Task not found in this project', 404);
}

/**
 * List the project's files this user may see (restricted files are left out
 * unless they have access). Provider metadata only; file bytes stay in the
 * user's cloud drive.
 */
export function listFiles(projectId: string, userId: string) {
  return db.file.findMany({
    where: { projectId, AND: [fileVisibleToUserWhere(userId)] },
    select: { ...fileSelect, uploadedBy: { select: { id: true, name: true, avatarColor: true } } },
    orderBy: { uploadedAt: 'desc' },
  });
}

/** Persist a project file's optional task association. */
export async function updateFileTaskLink(
  fileId: string,
  projectId: string,
  taskId: string,
  linked: boolean,
) {
  const [task, file] = await Promise.all([
    db.task.findFirst({
      where: { id: taskId, projectId },
      select: { id: true },
    }),
    db.file.findFirst({
      where: { id: fileId, projectId },
      select: { id: true, taskId: true },
    }),
  ]);
  if (!task) throw new AuthError('Task not found in this project', 404);
  if (!file) throw new AuthError('File not found in this project', 404);

  if (linked) {
    // Use a batch transaction rather than an interactive callback. Neon's
    // pooled connections can take longer than Prisma's 5-second interactive
    // timeout to complete several sequential round trips.
    await db.$transaction([
      db.taskFile.upsert({
        where: { taskId_fileId: { taskId, fileId } },
        create: { taskId, fileId },
        update: {},
      }),
      // Keep the first association populated for legacy file views without
      // replacing an existing primary association.
      db.file.updateMany({
        where: { id: fileId, taskId: null },
        data: { taskId },
      }),
    ]);
  } else {
    const replacement = file.taskId === taskId
      ? await db.taskFile.findFirst({
          where: { fileId, taskId: { not: taskId } },
          select: { taskId: true },
          orderBy: { createdAt: 'asc' },
        })
      : null;

    await db.$transaction([
      db.taskFile.deleteMany({ where: { taskId, fileId } }),
      ...(file.taskId === taskId
        ? [db.file.update({
          where: { id: fileId },
          data: { taskId: replacement?.taskId ?? null },
        })]
        : []),
    ]);
  }

  return db.file.findUniqueOrThrow({
    where: { id: fileId },
    select: { ...fileSelect, uploadedBy: { select: { id: true, name: true, avatarColor: true } } },
  });
}

/** Create a legacy external-link record. Binary uploads use createProviderFile. */
export async function createFile(projectId: string, uploadedById: string, input: CreateFileInput) {
  await assertTaskInProject(projectId, input.taskId);
  return db.file.create({
    data: {
      projectId,
      taskId: input.taskId ?? null,
      taskLinks: input.taskId ? { create: { taskId: input.taskId } } : undefined,
      name: input.name,
      size: input.size ?? 0,
      uploadedById,
      url: input.url ?? null,
      thumbnailUrl: input.thumbnailUrl ?? null,
    },
    select: { ...fileSelect, uploadedBy: { select: { id: true, name: true, avatarColor: true } } },
  });
}

export async function createProviderFile(
  projectId: string,
  uploadedById: string,
  input: CreateProviderFileInput,
) {
  await assertTaskInProject(projectId, input.taskId);
  return db.file.create({
    data: {
      projectId,
      uploadedById,
      taskId: input.taskId ?? null,
      taskLinks: input.taskId ? { create: { taskId: input.taskId } } : undefined,
      name: input.name,
      size: input.size,
      mimeType: input.mimeType,
      storageProvider: input.storageProvider,
      storageConnectionId: input.storageConnectionId,
      providerFileId: input.providerFileId,
      providerPath: input.providerPath,
      providerWebUrl: input.providerWebUrl ?? null,
    },
    select: { ...fileSelect, uploadedBy: { select: { id: true, name: true, avatarColor: true } } },
  });
}

export async function attachConnectedFile(
  projectId: string,
  userId: string,
  input: { provider: StorageProvider; providerFileId: string; taskId?: string | null },
) {
  await assertTaskInProject(projectId, input.taskId);
  const connection = await db.storageConnection.findUnique({
    where: { userId_provider: { userId, provider: input.provider } },
  });
  if (!connection) {
    throw new AuthError('Connect Google Drive before attaching files.', 409);
  }

  const adapter = getFileProviderAdapter(input.provider);
  const metadata = await adapter.getFileMetadata(connection, input.providerFileId);

  // Re-selecting the same Drive file should link the existing project file
  // to this task instead of creating duplicate project metadata.
  const existing = await db.file.findFirst({
    where: {
      projectId,
      storageConnectionId: connection.id,
      providerFileId: metadata.id,
    },
    select: { id: true },
  });

  if (existing) {
    if (input.taskId) {
      return updateFileTaskLink(existing.id, projectId, input.taskId, true);
    }
    return db.file.findUniqueOrThrow({
      where: { id: existing.id },
      select: { ...fileSelect, uploadedBy: { select: { id: true, name: true, avatarColor: true } } },
    });
  }

  return db.file.create({
    data: {
      projectId,
      uploadedById: userId,
      taskId: input.taskId ?? null,
      taskLinks: input.taskId ? { create: { taskId: input.taskId } } : undefined,
      name: metadata.name,
      size: metadata.size,
      mimeType: metadata.mimeType,
      storageProvider: input.provider,
      storageConnectionId: connection.id,
      providerFileId: metadata.id,
      providerWebUrl: metadata.webUrl ?? null,
      thumbnailUrl: metadata.thumbnailUrl ?? null,
      url: metadata.webUrl ?? null,
    },
    select: { ...fileSelect, uploadedBy: { select: { id: true, name: true, avatarColor: true } } },
  });
}

/**
 * Share a connected-provider file with a teammate via the provider's
 * permissions API (e.g. Google Drive permissions).
 *
 * Authorization policy:
 *   - Only the file owner (uploadedById) OR a project MANAGER/ADMIN/OWNER
 *     can share a file. Ordinary VIEWERs and MEMBERs cannot mutate
 *     another user's Google Drive permissions — that would allow them
 *     to grant arbitrary external emails access to files they don't own.
 *   - The target email MUST be a member of the same project (or workspace).
 *     This prevents sharing with arbitrary external emails under the guise
 *     of "share with teammate". If the target is not a project/workspace
 *     member, the request is rejected.
 *   - The caller's own OAuth connection is used — NOT the file owner's —
 *     so the permission is applied under the caller's identity, and only
 *     if the caller has their own connected storage.
 */
export async function shareFileWithTeammate(
  fileId: string,
  callerUserId: string,
  targetEmail: string,
  role: 'reader' | 'writer' = 'reader',
) {
  const file = await db.file.findUnique({
    where: { id: fileId },
    include: { storageConnection: true },
  });
  if (!file) throw new AuthError('File not found', 404);
  if (!file.storageProvider || !file.providerFileId) {
    throw new AuthError('Sharing is only supported for cloud provider files', 400);
  }

  // Authorization: only the file owner OR a project MANAGER+ can share.
  const isFileOwner = file.uploadedById === callerUserId;
  if (!isFileOwner) {
    const callerMembership = await db.projectMember.findUnique({
      where: { projectId_userId: { projectId: file.projectId, userId: callerUserId } },
      select: { role: true },
    });
    if (!callerMembership) {
      throw new AuthError('You do not have access to this project', 403);
    }
    const managerRoles = ['OWNER', 'ADMIN'];
    if (!managerRoles.includes(callerMembership.role)) {
      throw new AuthError(
        'Only the file owner or a project manager can share connected files',
        403,
      );
    }
  }

  // Validate that the target email is a project or workspace member.
  // This prevents sharing with arbitrary external emails.
  const targetUser = await db.user.findUnique({
    where: { email: targetEmail.toLowerCase() },
    select: { id: true },
  });
  if (!targetUser) {
    throw new AuthError(
      'The recipient is not a Swifter Manager user. Only project/workspace members can be shared with.',
      400,
    );
  }
  const targetIsProjectMember = await db.projectMember.findUnique({
    where: { projectId_userId: { projectId: file.projectId, userId: targetUser.id } },
    select: { userId: true },
  });
  if (!targetIsProjectMember) {
    // Check workspace membership as a fallback.
    const workspace = await db.workspace.findFirst({
      where: { projects: { some: { id: file.projectId } } },
      select: { id: true },
    });
    if (workspace) {
      const targetIsWorkspaceMember = await db.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId: workspace.id, userId: targetUser.id } },
        select: { userId: true },
      });
      if (!targetIsWorkspaceMember) {
        throw new AuthError(
          'The recipient is not a member of this project or workspace',
          400,
        );
      }
    } else {
      throw new AuthError(
        'The recipient is not a member of this project',
        400,
      );
    }
  }

  // Use the CALLER's own OAuth connection — NOT the file owner's — so
  // the permission is applied under the caller's identity. If the caller
  // doesn't have their own connected storage for this provider, reject.
  const connection = await db.storageConnection.findUnique({
    where: { userId_provider: { userId: callerUserId, provider: file.storageProvider } },
  });
  if (!connection) {
    throw new AuthError(
      `You must connect your own ${file.storageProvider} account in Settings before sharing files`,
      409,
    );
  }

  const adapter = getFileProviderAdapter(file.storageProvider);
  await adapter.shareFile(connection, file.providerFileId, { email: targetEmail, role });
}

/** Delete Swifter Manager file reference metadata. */
export async function deleteFile(fileId: string, userId: string, isManager: boolean) {
  const file = await db.file.findUnique({
    where: { id: fileId },
    select: {
      uploadedById: true,
      providerFileId: true,
      providerPath: true,
      storageConnection: true,
    },
  });
  if (!file) throw new AuthError('File not found', 404);
  if (file.uploadedById !== userId && !isManager) {
    throw new AuthError('You can only remove files you attached', 403);
  }

  // Delete Swifter Manager attachment record
  await db.file.delete({ where: { id: fileId } });
}

/** Compatibility guard used only by the legacy R2 confirmation endpoint. */
export function validateR2KeyForProject(r2Key: string, projectId: string): boolean {
  return r2Key.startsWith(`projects/${projectId}/`);
}
