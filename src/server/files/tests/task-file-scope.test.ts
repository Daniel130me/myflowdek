/**
 * Files may only be linked to tasks in the same project (needs PostgreSQL).
 *
 * Upload and attach routes check the caller's permission on the project in
 * the URL but read `taskId` from the body, so the service must refuse a task
 * from another project.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { AuthError } from '@/server/auth/authorization';
import { assertTaskInProject, createFile } from '@/server/files/file.service';

const prisma = new PrismaClient();
const runId = Date.now().toString(36);
const ownerEmail = `test-${runId}-files-owner@demo.swiftermanager.com`;
const workspaceSlug = `test-${runId}-files-workspace`;

let ownerId = '';
let projectA = '';
let projectB = '';
let taskInB = '';

before(async () => {
  const owner = await prisma.user.create({ data: { email: ownerEmail, name: 'Files Test Owner', passwordHash: 'hash' } });
  const workspace = await prisma.workspace.create({
    data: { name: 'Files Test Workspace', slug: workspaceSlug, members: { create: { userId: owner.id, role: 'OWNER' } } },
  });
  const [a, b] = await Promise.all([
    prisma.project.create({ data: { name: 'Project A', ownerId: owner.id, workspaceId: workspace.id } }),
    prisma.project.create({ data: { name: 'Project B', ownerId: owner.id, workspaceId: workspace.id } }),
  ]);
  const task = await prisma.task.create({ data: { projectId: b.id, name: 'Task in B' } });
  ownerId = owner.id;
  projectA = a.id;
  projectB = b.id;
  taskInB = task.id;
});

after(async () => {
  await prisma.task.deleteMany({ where: { projectId: { in: [projectA, projectB] } } });
  await prisma.file.deleteMany({ where: { projectId: { in: [projectA, projectB] } } });
  await prisma.project.deleteMany({ where: { id: { in: [projectA, projectB] } } });
  await prisma.workspace.deleteMany({ where: { slug: workspaceSlug } });
  await prisma.user.deleteMany({ where: { email: ownerEmail } });
  await prisma.$disconnect();
});

describe('task and file project scope', () => {
  test('a task from another project is refused', async () => {
    await assert.rejects(
      createFile(projectA, ownerId, { name: 'link.pdf', url: 'https://example.com/link.pdf', taskId: taskInB }),
      (error: unknown) => error instanceof AuthError && error.statusCode === 404,
    );
  });

  test('a task in the same project, or no task, is accepted', async () => {
    await assertTaskInProject(projectB, taskInB);
    await assertTaskInProject(projectA, null);
    const file = await createFile(projectB, ownerId, { name: 'ok.pdf', url: 'https://example.com/ok.pdf', taskId: taskInB });
    assert.equal(file.taskId, taskInB);
  });
});
