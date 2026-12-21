/**
 * Per-file access (needs PostgreSQL).
 *
 * A restricted file is visible only to its uploader, project owners/admins
 * and the members it was shared with, and every read path honours that.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { AuthError } from '@/server/auth/authorization';
import { listFiles } from '@/server/files/file.service';
import { getFileAccess, requireFileAccess, updateFileAccess } from '@/server/files/file-access';
import { createComment, listComments } from '@/server/comments/comment.service';

const prisma = new PrismaClient();
const runId = Date.now().toString(36);
const emailFor = (role: string) => `test-${runId}-access-${role}@demo.swiftermanager.com`;
const workspaceSlug = `test-${runId}-access-workspace`;

const ids = { owner: '', uploader: '', teammate: '', other: '', outsider: '', project: '', task: '', file: '' };

const isNotFound = (error: unknown) => error instanceof AuthError && error.statusCode === 404;

before(async () => {
  const [owner, uploader, teammate, other, outsider] = await Promise.all(
    ['owner', 'uploader', 'teammate', 'other', 'outsider'].map(role =>
      prisma.user.create({ data: { email: emailFor(role), name: `Access ${role}`, passwordHash: 'hash' } })),
  );
  const workspace = await prisma.workspace.create({ data: { name: 'Access Workspace', slug: workspaceSlug } });
  const project = await prisma.project.create({
    data: {
      name: 'Access Project',
      ownerId: owner.id,
      workspaceId: workspace.id,
      members: {
        create: [
          { userId: owner.id, role: 'OWNER' },
          { userId: uploader.id, role: 'MEMBER' },
          { userId: teammate.id, role: 'MEMBER' },
          { userId: other.id, role: 'VIEWER' },
        ],
      },
    },
  });
  const task = await prisma.task.create({ data: { projectId: project.id, name: 'Access task' } });
  const file = await prisma.file.create({
    data: { projectId: project.id, name: 'salaries.xlsx', uploadedById: uploader.id, url: 'https://example.com/s.xlsx' },
  });
  Object.assign(ids, {
    owner: owner.id, uploader: uploader.id, teammate: teammate.id, other: other.id, outsider: outsider.id,
    project: project.id, task: task.id, file: file.id,
  });
});

after(async () => {
  await prisma.comment.deleteMany({ where: { projectId: ids.project } });
  await prisma.file.deleteMany({ where: { projectId: ids.project } });
  await prisma.task.deleteMany({ where: { projectId: ids.project } });
  await prisma.project.deleteMany({ where: { id: ids.project } });
  await prisma.workspace.deleteMany({ where: { slug: workspaceSlug } });
  await prisma.user.deleteMany({ where: { email: { startsWith: `test-${runId}-access-` } } });
  await prisma.$disconnect();
});

describe('per-file access', () => {
  test('a new file is visible to the whole project and to nobody outside it', async () => {
    for (const member of [ids.owner, ids.uploader, ids.teammate, ids.other]) {
      await requireFileAccess(member, ids.file);
    }
    await assert.rejects(requireFileAccess(ids.outsider, ids.file), (e: unknown) => e instanceof AuthError && e.statusCode === 403);
  });

  test('only the uploader or an admin can restrict it, and only to project members', async () => {
    await assert.rejects(
      updateFileAccess(ids.teammate, ids.file, { visibility: 'RESTRICTED', memberIds: [] }),
      (e: unknown) => e instanceof AuthError && e.statusCode === 403,
    );
    await assert.rejects(
      updateFileAccess(ids.uploader, ids.file, { visibility: 'RESTRICTED', memberIds: [ids.outsider] }),
      (e: unknown) => e instanceof AuthError && e.statusCode === 400,
    );
    const result = await updateFileAccess(ids.uploader, ids.file, { visibility: 'RESTRICTED', memberIds: [ids.teammate, ids.uploader] });
    // The uploader always sees their file, so they aren't stored as a grant.
    assert.deepEqual(result.memberIds, [ids.teammate]);
  });

  test('a restricted file is hidden from members without access on every read path', async () => {
    // Shared member, uploader and owner can open it.
    for (const member of [ids.teammate, ids.uploader, ids.owner]) {
      await requireFileAccess(member, ids.file);
    }
    // Everyone else gets "not found", so the file's existence isn't revealed.
    await assert.rejects(requireFileAccess(ids.other, ids.file), isNotFound);
    assert.equal((await listFiles(ids.project, ids.other)).some(f => f.id === ids.file), false);
    assert.equal((await listFiles(ids.project, ids.teammate)).some(f => f.id === ids.file), true);

    // A comment can carry it, but only people with access see the attachment.
    await createComment(ids.project, ids.teammate, { taskId: ids.task, text: 'See attached', fileIds: [ids.file] });
    const seenByOther = await listComments(ids.project, ids.other, ids.task);
    const seenByOwner = await listComments(ids.project, ids.owner, ids.task);
    assert.equal(seenByOther[0].attachments.length, 0);
    assert.equal(seenByOwner[0].attachments.length, 1);

    // Someone without access can't attach it to their own comment.
    await assert.rejects(
      createComment(ids.project, ids.other, { taskId: ids.task, text: '', fileIds: [ids.file] }),
      (e: unknown) => e instanceof AuthError && e.statusCode === 400,
    );
  });

  test('a grant stops working once the member leaves the project', async () => {
    await prisma.projectMember.delete({ where: { projectId_userId: { projectId: ids.project, userId: ids.teammate } } });
    await assert.rejects(requireFileAccess(ids.teammate, ids.file), (e: unknown) => e instanceof AuthError && e.statusCode === 403);
    await prisma.projectMember.create({ data: { projectId: ids.project, userId: ids.teammate, role: 'MEMBER' } });
  });

  test('switching back to the whole project clears the old grants', async () => {
    await updateFileAccess(ids.owner, ids.file, { visibility: 'PROJECT', memberIds: [ids.teammate] });
    const access = await getFileAccess(ids.other, ids.file);
    assert.equal(access.visibility, 'PROJECT');
    assert.deepEqual(access.memberIds, []);
    assert.equal(access.canManage, false);
  });
});
