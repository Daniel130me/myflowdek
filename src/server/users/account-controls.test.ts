import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import { db } from '@/server/db/client';
import { TOKEN_TYPES } from '@/server/email/constants';
import { confirmEmailChange, hashToken } from './email-change.service';
import { deleteAccount, deletionPreview } from './account-deletion.service';
import { buildDataExport } from './data-export.service';
import { listWorkspaceActivity } from '@/server/workspaces/activity-log.service';
import { audit } from '@/server/audit/log';

const unique = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const makeUser = (label: string) => db.user.create({ data: { email: `${label}-${unique()}@example.com`, name: label } });

async function linkToken(userId: string, pendingEmail: string, hoursValid = 24) {
  const raw = randomBytes(16).toString('hex');
  await db.user.update({ where: { id: userId }, data: { pendingEmail } });
  await db.verificationToken.create({
    data: { userId, token: hashToken(raw), type: TOKEN_TYPES.EMAIL_CHANGE, expiresAt: new Date(Date.now() + hoursValid * 3_600_000) },
  });
  return raw;
}

test('confirming an email change switches the email and signs other sessions out', async () => {
  const user = await makeUser('change');
  const newEmail = `new-${unique()}@example.com`;
  try {
    const raw = await linkToken(user.id, newEmail);
    assert.deepEqual(await confirmEmailChange(raw), { email: newEmail });
    const after = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    assert.equal(after.email, newEmail);
    assert.equal(after.pendingEmail, null);
    assert.equal(after.sessionVersion, user.sessionVersion + 1);
    await assert.rejects(confirmEmailChange(raw), 'a link works once');
  } finally {
    await db.user.delete({ where: { id: user.id } });
  }
});

test('an email change is refused if someone took the address meanwhile, or the link expired', async () => {
  const user = await makeUser('change');
  const other = await makeUser('other');
  try {
    await assert.rejects(confirmEmailChange(await linkToken(user.id, other.email)));
    await assert.rejects(confirmEmailChange(await linkToken(user.id, `late-${unique()}@example.com`, -1)));
    assert.equal((await db.user.findUniqueOrThrow({ where: { id: user.id } })).email, user.email);
  } finally {
    await db.user.deleteMany({ where: { id: { in: [user.id, other.id] } } });
  }
});

test('deleting an account is blocked by a shared workspace, and otherwise anonymises it', async () => {
  const owner = await makeUser('owner');
  const member = await makeUser('member');
  const shared = await db.workspace.create({ data: { name: 'Shared', slug: `shared-${unique()}`, members: { create: [{ userId: owner.id, role: 'OWNER' }, { userId: member.id, role: 'MEMBER' }] } } });
  const solo = await db.workspace.create({ data: { name: 'Solo', slug: `solo-${unique()}`, members: { create: [{ userId: member.id, role: 'OWNER' }] } } });
  try {
    const blocked = await deletionPreview(owner.id);
    assert.equal(blocked.blockers.length, 1, 'owner of a workspace with others must hand it over first');
    await assert.rejects(deleteAccount(owner.id));

    const preview = await deletionPreview(member.id);
    assert.deepEqual(preview.blockers, []);
    assert.deepEqual(preview.workspacesToDelete.map((ws) => ws.id), [solo.id]);

    await deleteAccount(member.id);
    const gone = await db.user.findUniqueOrThrow({ where: { id: member.id } });
    assert.equal(gone.name, 'Deleted user');
    assert.match(gone.email, /@deleted\.invalid$/);
    assert.equal(gone.passwordHash, null);
    assert.ok(gone.deletedAt);
    assert.equal(await db.workspace.count({ where: { id: solo.id } }), 0, 'their solo workspace is gone');
    assert.equal(await db.workspaceMember.count({ where: { userId: member.id } }), 0, 'they left the shared workspace');
    assert.equal(await db.workspace.count({ where: { id: shared.id } }), 1, 'the shared workspace stays');
  } finally {
    await db.workspace.deleteMany({ where: { id: { in: [shared.id, solo.id] } } });
    await db.user.deleteMany({ where: { id: { in: [owner.id, member.id] } } });
  }
});

test('the data export holds the account without secrets', async () => {
  const user = await makeUser('export');
  try {
    await db.user.update({ where: { id: user.id }, data: { passwordHash: 'hash', twoFactorSecret: 'secret' } });
    const data = await buildDataExport(user.id);
    const text = JSON.stringify(data);
    assert.equal(data.account.email, user.email);
    assert.ok(!text.includes('passwordHash') && !text.includes('twoFactorSecret'), 'no password hash or two-step secret');
  } finally {
    await db.user.delete({ where: { id: user.id } });
  }
});

test('the workspace activity log shows member changes for that workspace only', async () => {
  const owner = await makeUser('owner');
  const target = await makeUser('target');
  const workspace = await db.workspace.create({ data: { name: 'Log', slug: `log-${unique()}`, members: { create: [{ userId: owner.id, role: 'OWNER' }] } } });
  try {
    await audit({ userId: owner.id, action: 'workspace_member_role_changed', meta: { workspaceId: workspace.id, targetUserId: target.id, role: 'ADMIN' } });
    await audit({ userId: owner.id, action: 'workspace_member_removed', meta: { workspaceId: 'some-other-workspace', targetUserId: target.id } });
    const { items } = await listWorkspaceActivity(workspace.id);
    assert.equal(items.length, 1);
    assert.equal(items[0].summary, 'made target Admin');
    assert.equal(items[0].actor?.name, 'owner');
  } finally {
    await db.auditLog.deleteMany({ where: { userId: owner.id } });
    await db.workspace.delete({ where: { id: workspace.id } });
    await db.user.deleteMany({ where: { id: { in: [owner.id, target.id] } } });
  }
});
