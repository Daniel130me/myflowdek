import assert from 'node:assert/strict';
import test from 'node:test';

import { AuthError } from '@/server/auth/authorization';
import { db } from '@/server/db/client';
import {
  changeAccountFocusBeforeOnboarding,
  completeFreelancerOnboarding,
  startTeamWorkspace,
} from './freelancer.service';
import { completeOnboarding } from './service';

const isConflict = (error: unknown) => error instanceof AuthError && error.statusCode === 409;
const newUser = (label: string, data: { accountFocus?: 'TEAM' | 'FREELANCE' } = {}) => {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return db.user.create({ data: { email: `${label}-${id}@example.com`, name: 'Freelance Test', ...data } });
};

test('accounts are team accounts unless they chose freelance work', async () => {
  const user = await newUser('focus-default');
  try {
    assert.equal(user.accountFocus, 'TEAM');
  } finally {
    await db.user.delete({ where: { id: user.id } });
  }
});

test('a freelancer is set up without any workspace, exactly once', async () => {
  const user = await newUser('freelancer-setup', { accountFocus: 'FREELANCE' });
  try {
    await completeFreelancerOnboarding(user.id);
    const after = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { onboardedAt: true } });
    assert.ok(after.onboardedAt);
    assert.equal(await db.workspaceMember.count({ where: { userId: user.id } }), 0);
    await assert.rejects(completeFreelancerOnboarding(user.id), isConflict);
  } finally {
    await db.user.delete({ where: { id: user.id } });
  }
});

test('the two setups refuse the other kind of account', async () => {
  const team = await newUser('team-account');
  const freelancer = await newUser('freelance-account', { accountFocus: 'FREELANCE' });
  try {
    await assert.rejects(completeFreelancerOnboarding(team.id), isConflict);
    await assert.rejects(completeOnboarding(freelancer.id, {}), isConflict);
    assert.equal(await db.workspaceMember.count({ where: { userId: freelancer.id } }), 0, 'no workspace was created');
  } finally {
    await db.user.deleteMany({ where: { id: { in: [team.id, freelancer.id] } } });
  }
});

test('the sign-up choice can change only before setup finishes', async () => {
  const user = await newUser('focus-switch');
  try {
    await changeAccountFocusBeforeOnboarding(user.id, 'FREELANCE');
    assert.equal((await db.user.findUniqueOrThrow({ where: { id: user.id } })).accountFocus, 'FREELANCE');
    await completeFreelancerOnboarding(user.id);
    await assert.rejects(changeAccountFocusBeforeOnboarding(user.id, 'TEAM'), isConflict);
  } finally {
    await db.user.delete({ where: { id: user.id } });
  }
});

test('a set-up freelancer can start a team workspace, which switches them to the team view', async () => {
  const user = await newUser('freelancer-workspace', { accountFocus: 'FREELANCE' });
  let workspaceId: string | null = null;
  try {
    // Not before setup is finished.
    await assert.rejects(startTeamWorkspace(user.id), isConflict);
    await completeFreelancerOnboarding(user.id);

    ({ workspaceId } = await startTeamWorkspace(user.id));
    const membership = await db.workspaceMember.findFirstOrThrow({ where: { userId: user.id, workspaceId } });
    assert.equal(membership.role, 'OWNER');
    assert.equal((await db.user.findUniqueOrThrow({ where: { id: user.id } })).accountFocus, 'TEAM');

    // A second click does not create a second workspace.
    await assert.rejects(startTeamWorkspace(user.id), isConflict);
    assert.equal(await db.workspaceMember.count({ where: { userId: user.id } }), 1);
  } finally {
    if (workspaceId) await db.workspace.delete({ where: { id: workspaceId } });
    await db.user.delete({ where: { id: user.id } });
  }
});
