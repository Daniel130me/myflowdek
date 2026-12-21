import assert from 'node:assert/strict';
import test from 'node:test';

import { db } from '@/server/db/client';
import { routes } from '@/shared/navigation/routes';
import {
  NOTICE_DETAIL_MAX_LENGTH,
  TALENT_NOTICE_TYPES,
  recordTalentNotice,
  renderTalentNotice,
  runWithTalentNotices,
} from './talent-notifications';
import { createTaskTalentInvitation, respondToOwnTalentInvitation } from './task-talent.service';

const runId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

test('every notice type reads as a full sentence, with or without a detail', () => {
  for (const type of TALENT_NOTICE_TYPES) {
    const { message } = renderTalentNotice(type, 'Ada', 'Website launch', '₦50,000');
    assert.doesNotMatch(message, /undefined|null/, type);
    assert.match(message, /Website launch/, type);
    const { message: bare } = renderTalentNotice(type, null, 'Website launch', null);
    assert.doesNotMatch(bare, /undefined|null|Reason: $/, type);
  }
});

test('long free text in a notice is cut, and a missing name gets a neutral one', () => {
  const longReason = 'x'.repeat(NOTICE_DETAIL_MAX_LENGTH * 2);
  const { message } = renderTalentNotice('talent_engagement_cancelled', '  ', 'Logo', longReason);
  assert.match(message, /^A Swifter Manager user cancelled/);
  assert.ok(message.length < NOTICE_DETAIL_MAX_LENGTH + 100);
});

test('a notice stores its link, emails only when its step does, and drops unsafe links', async () => {
  const id = runId();
  const recipient = await db.user.create({ data: { email: `notice-to-${id}@example.com`, name: 'Recipient' } });
  const actor = await db.user.create({ data: { email: `notice-from-${id}@example.com`, name: 'Kemi' } });
  try {
    const emailed = await db.$transaction((tx) => recordTalentNotice(tx, {
      type: 'talent_engagement_offer',
      recipientId: recipient.id,
      actorId: actor.id,
      subject: 'Onboarding screens',
      link: routes.talentEngagement('abc'),
    }));
    assert.equal(emailed?.to, recipient.email);
    assert.match(emailed?.text ?? '', /Kemi sent you a contract offer for "Onboarding screens"/);
    assert.match(emailed?.text ?? '', /\/talent\/engagements\/abc/);

    const quiet = await db.$transaction((tx) => recordTalentNotice(tx, {
      type: 'talent_proposal_shortlisted',
      recipientId: recipient.id,
      actorId: actor.id,
      subject: 'Brand refresh',
      link: 'https://evil.example/phish',
    }));
    assert.equal(quiet, null, 'shortlisting stays in-app');

    const stored = await db.notification.findMany({ where: { userId: recipient.id }, orderBy: { createdAt: 'asc' } });
    assert.equal(stored.length, 2);
    assert.equal(stored[0].link, '/talent/engagements/abc');
    assert.equal(stored[1].link, null, 'an off-site link is never stored');
  } finally {
    await db.user.deleteMany({ where: { id: { in: [recipient.id, actor.id] } } });
  }
});

test('a change that fails records no notice', async () => {
  const id = runId();
  const recipient = await db.user.create({ data: { email: `notice-rollback-${id}@example.com`, name: 'Recipient' } });
  try {
    await assert.rejects(runWithTalentNotices(async (_tx, notify) => {
      await notify({ type: 'talent_invitation', recipientId: recipient.id, actorId: null, subject: 'Task', link: routes.talentInvitations() });
      throw new Error('the change failed');
    }), /the change failed/);
    assert.equal(await db.notification.count({ where: { userId: recipient.id } }), 0);
  } finally {
    await db.user.delete({ where: { id: recipient.id } });
  }
});

test('invitations notify the professional, and the answer notifies the person who invited', async () => {
  const id = runId();
  const client = await db.user.create({ data: { email: `inv-client-${id}@example.com`, name: 'Ada Okafor' } });
  const pro = await db.user.create({ data: { email: `inv-pro-${id}@example.com`, name: 'Tosin' } });
  const workspace = await db.workspace.create({ data: { name: 'Invite notices', slug: `invite-notices-${id}`, members: { create: { userId: client.id, role: 'OWNER' } } } });
  try {
    const profile = await db.professionalProfile.create({
      data: { userId: pro.id, slug: `inv-pro-${id}`, status: 'PUBLISHED', visibility: 'FLOWDEK_USERS' },
    });
    const project = await db.project.create({
      data: { name: 'Invite project', ownerId: client.id, workspaceId: workspace.id, members: { create: { userId: client.id, role: 'OWNER' } } },
    });
    const task = await db.task.create({ data: { projectId: project.id, name: 'Mobile app redesign', createdById: client.id } });

    const invitation = await createTaskTalentInvitation(task.id, client.id, { professionalProfileId: profile.id });
    const proNotice = await db.notification.findFirstOrThrow({ where: { userId: pro.id, type: 'talent_invitation' } });
    assert.equal(proNotice.message, 'Ada Okafor invited you to work on "Mobile app redesign".');
    assert.equal(proNotice.link, routes.talentInvitations());
    assert.equal(proNotice.projectId, null, 'the professional is not on the project');

    await respondToOwnTalentInvitation(pro.id, invitation.id, 'ACCEPTED');
    const clientNotice = await db.notification.findFirstOrThrow({ where: { userId: client.id, type: 'talent_invitation_accepted' } });
    assert.equal(clientNotice.message, 'Tosin accepted your invitation for "Mobile app redesign".');
    assert.equal(clientNotice.link, routes.task(project.id, task.id));
  } finally {
    await db.workspace.delete({ where: { id: workspace.id } });
    await db.user.deleteMany({ where: { id: { in: [client.id, pro.id] } } });
  }
});
