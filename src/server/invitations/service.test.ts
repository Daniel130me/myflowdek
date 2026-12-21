/**
 * Invitation lifecycle integration tests.
 *
 * These tests use PostgreSQL so they cover the status transitions that allow
 * workspace managers to remove a pending invitation and retry failed email
 * delivery safely.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { AuthError } from '@/server/auth/authorization';
import {
  createInvitation,
  getInvitationByToken,
  hashToken,
  listInvitations,
  resendInvitation,
  revokeInvitation,
} from '@/server/invitations/service';

const prisma = new PrismaClient();
const runId = Date.now().toString(36);
const ownerEmail = `test-${runId}-invitation-owner@demo.swiftermanager.com`;
const workspaceSlug = `test-${runId}-invitation-workspace`;

let ownerId: string;
let workspaceId: string;

async function cleanup(): Promise<void> {
  await prisma.workspace.deleteMany({ where: { slug: workspaceSlug } });
  await prisma.user.deleteMany({ where: { email: ownerEmail } });
}

before(async () => {
  await cleanup();

  const owner = await prisma.user.create({
    data: { email: ownerEmail, name: 'Invitation Test Owner', passwordHash: 'hash' },
  });
  const workspace = await prisma.workspace.create({
    data: {
      name: 'Invitation Test Workspace',
      slug: workspaceSlug,
      members: { create: { userId: owner.id, role: 'OWNER' } },
    },
  });

  ownerId = owner.id;
  workspaceId = workspace.id;
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe('invitation lifecycle', () => {
  test('revoking removes an invitation from the pending list', async () => {
    const email = `test-${runId}-revoke@demo.swiftermanager.com`;
    const invitation = await createInvitation(
      workspaceId,
      ownerId,
      { email, role: 'MEMBER' },
      async () => true,
    );

    await revokeInvitation(workspaceId, invitation.id);

    const persisted = await prisma.invitation.findUnique({
      where: { id: invitation.id },
      select: { status: true },
    });
    const pending = await listInvitations(workspaceId);

    assert.equal(persisted?.status, 'REVOKED');
    assert.equal(pending.some((item) => item.id === invitation.id), false);
  });

  test('failed email delivery revokes the unusable token and permits retry', async () => {
    const email = `test-${runId}-retry@demo.swiftermanager.com`;

    await assert.rejects(
      createInvitation(
        workspaceId,
        ownerId,
        { email, role: 'MEMBER' },
        async () => false,
      ),
      (error: unknown) =>
        error instanceof AuthError &&
        error.statusCode === 502 &&
        error.message.includes('could not be sent'),
    );

    const failedAttempt = await prisma.invitation.findFirst({
      where: { workspaceId, email },
      orderBy: { createdAt: 'asc' },
      select: { status: true },
    });
    assert.equal(failedAttempt?.status, 'REVOKED');

    const retry = await createInvitation(
      workspaceId,
      ownerId,
      { email, role: 'MEMBER' },
      async () => true,
    );
    assert.equal(retry.status, 'PENDING');
  });

  test('resend emails a fresh link, restarts expiry and retires the old link', async () => {
    const email = `test-${runId}-resend@demo.swiftermanager.com`;
    let firstToken = '';
    const invitation = await createInvitation(workspaceId, ownerId, { email, role: 'MEMBER' }, async (_to, token) => {
      firstToken = token;
      return true;
    });
    // Pretend the first link is about to expire.
    await prisma.invitation.update({ where: { id: invitation.id }, data: { expiresAt: new Date(Date.now() + 1000) } });

    let secondToken = '';
    const renewed = await resendInvitation(workspaceId, invitation.id, ownerId, async (_to, token) => {
      secondToken = token;
      return true;
    });

    assert.notEqual(secondToken, firstToken);
    assert.equal(renewed.status, 'PENDING');
    assert.ok(new Date(renewed.expiresAt).getTime() > Date.now() + 60 * 60 * 1000);
    await assert.rejects(getInvitationByToken(firstToken), (error: unknown) => error instanceof AuthError && error.statusCode === 404);
    const viaNewLink = await getInvitationByToken(secondToken);
    assert.equal(viaNewLink.id, invitation.id);
  });

  test('resend revives an expired invitation and refuses closed ones', async () => {
    const email = `test-${runId}-expired@demo.swiftermanager.com`;
    const invitation = await createInvitation(workspaceId, ownerId, { email, role: 'VIEWER' }, async () => true);
    await prisma.invitation.update({ where: { id: invitation.id }, data: { status: 'EXPIRED', expiresAt: new Date(Date.now() - 1000) } });

    const revived = await resendInvitation(workspaceId, invitation.id, ownerId, async () => true);
    assert.equal(revived.status, 'PENDING');

    await revokeInvitation(workspaceId, invitation.id);
    await assert.rejects(
      resendInvitation(workspaceId, invitation.id, ownerId, async () => true),
      (error: unknown) => error instanceof AuthError && error.statusCode === 409,
    );
  });

  test('resend keeps the invitation pending when the email fails, so it can be retried', async () => {
    const email = `test-${runId}-resend-fail@demo.swiftermanager.com`;
    const invitation = await createInvitation(workspaceId, ownerId, { email, role: 'MEMBER' }, async () => true);

    await assert.rejects(
      resendInvitation(workspaceId, invitation.id, ownerId, async () => false),
      (error: unknown) => error instanceof AuthError && error.statusCode === 502,
    );
    const persisted = await prisma.invitation.findUnique({ where: { id: invitation.id }, select: { status: true } });
    assert.equal(persisted?.status, 'PENDING');
  });

  test('resend only works inside the invitation\'s own workspace', async () => {
    const email = `test-${runId}-idor@demo.swiftermanager.com`;
    const invitation = await createInvitation(workspaceId, ownerId, { email, role: 'MEMBER' }, async () => true);
    await assert.rejects(
      resendInvitation('another-workspace-id', invitation.id, ownerId, async () => true),
      (error: unknown) => error instanceof AuthError && error.statusCode === 404,
    );
  });

  test('an expired pending invitation no longer blocks inviting the same email', async () => {
    const email = `test-${runId}-reinvite@demo.swiftermanager.com`;
    const first = await createInvitation(workspaceId, ownerId, { email, role: 'MEMBER' }, async () => true);
    await prisma.invitation.update({ where: { id: first.id }, data: { expiresAt: new Date(Date.now() - 1000) } });

    const second = await createInvitation(workspaceId, ownerId, { email, role: 'MEMBER' }, async () => true);
    const old = await prisma.invitation.findUnique({ where: { id: first.id }, select: { status: true } });
    assert.equal(old?.status, 'EXPIRED');
    assert.equal(second.status, 'PENDING');
    // Only the hash is stored, never a raw token.
    const stored = await prisma.invitation.findUnique({ where: { id: second.id }, select: { token: true } });
    assert.equal(stored?.token.length, hashToken('x').length);
  });
});
