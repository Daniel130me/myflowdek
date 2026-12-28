/**
 * @mentions in comments and replies (needs PostgreSQL).
 *
 * Mention ids arrive from the browser, so the server notifies only members
 * of the comment's project, each once, and never the author.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { createComment } from '@/server/comments/comment.service';
import { NOTIFICATION_TYPES } from '@/server/notifications/constants';

const prisma = new PrismaClient();
const runId = Date.now().toString(36);
const emailFor = (role: string) => `test-${runId}-mention-${role}@demo.swiftermanager.com`;
const workspaceSlug = `test-${runId}-mention-workspace`;

const ids = { author: '', teammate: '', outsider: '', project: '', task: '' };

const mentionNotices = (userId: string) =>
  prisma.notification.count({ where: { userId, type: NOTIFICATION_TYPES.MENTIONED, projectId: ids.project } });

before(async () => {
  const [author, teammate, outsider] = await Promise.all(
    ['author', 'teammate', 'outsider'].map(role =>
      prisma.user.create({ data: { email: emailFor(role), name: `Mention ${role}`, passwordHash: 'hash' } })),
  );
  const workspace = await prisma.workspace.create({ data: { name: 'Mention Workspace', slug: workspaceSlug } });
  const project = await prisma.project.create({
    data: {
      name: 'Mention Project',
      ownerId: author.id,
      workspaceId: workspace.id,
      members: { create: [{ userId: author.id, role: 'OWNER' }, { userId: teammate.id, role: 'MEMBER' }] },
    },
  });
  const task = await prisma.task.create({ data: { projectId: project.id, name: 'Mention task' } });
  Object.assign(ids, { author: author.id, teammate: teammate.id, outsider: outsider.id, project: project.id, task: task.id });
});

after(async () => {
  await prisma.notification.deleteMany({ where: { projectId: ids.project } });
  await prisma.comment.deleteMany({ where: { projectId: ids.project } });
  await prisma.task.deleteMany({ where: { projectId: ids.project } });
  await prisma.project.deleteMany({ where: { id: ids.project } });
  await prisma.workspace.deleteMany({ where: { slug: workspaceSlug } });
  await prisma.user.deleteMany({ where: { email: { startsWith: `test-${runId}-mention-` } } });
  await prisma.$disconnect();
});

describe('comment mentions', () => {
  test('notifies project members once, never the author or people outside the project', async () => {
    const comment = await createComment(ids.project, ids.author, {
      taskId: ids.task,
      text: 'Over to you @Mention',
      mentionedUserIds: [ids.teammate, ids.teammate, ids.outsider, ids.author],
    });

    assert.equal(await mentionNotices(ids.teammate), 1);
    assert.equal(await mentionNotices(ids.outsider), 0);
    assert.equal(await mentionNotices(ids.author), 0);
    const recorded = await prisma.commentMention.findMany({ where: { commentId: comment.id }, select: { userId: true } });
    assert.deepEqual(recorded.map(r => r.userId), [ids.teammate]);
  });

  test('a mention in a reply notifies the mentioned member too', async () => {
    const parent = await createComment(ids.project, ids.author, { taskId: ids.task, text: 'Parent' });
    const before = await mentionNotices(ids.teammate);
    await createComment(ids.project, ids.author, {
      taskId: ids.task,
      text: 'Reply for @Mention',
      parentId: parent.id,
      mentionedUserIds: [ids.teammate],
    });
    assert.equal(await mentionNotices(ids.teammate), before + 1);
  });
});
