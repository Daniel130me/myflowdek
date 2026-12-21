import assert from 'node:assert/strict';
import test from 'node:test';
import { Prisma } from '@prisma/client';

import { db } from '@/server/db/client';
import { routes } from '@/shared/navigation/routes';
import { getFreelancerHome } from './freelancer-home.service';

test('a freelancer without a profile gets an empty home', async () => {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const user = await db.user.create({ data: { email: `home-empty-${id}@example.com` } });
  try {
    const home = await getFreelancerHome(user.id);
    assert.equal(home.profile, null);
    assert.deepEqual(home.needsYou, []);
    assert.equal(home.payoutAccount, null);
  } finally {
    await db.user.delete({ where: { id: user.id } });
  }
});

test('the home lists what waits on the freelancer and sums their pay', async () => {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const client = await db.user.create({ data: { email: `home-client-${id}@example.com`, name: 'Kemi' } });
  const pro = await db.user.create({ data: { email: `home-pro-${id}@example.com`, name: 'Tosin' } });
  const workspace = await db.workspace.create({ data: { name: 'Home test', slug: `home-test-${id}`, members: { create: { userId: client.id, role: 'OWNER' } } } });
  try {
    const profile = await db.professionalProfile.create({ data: { userId: pro.id, slug: `home-pro-${id}`, professionalTitle: 'Designer' } });
    const project = await db.project.create({ data: { name: 'Home project', ownerId: client.id, workspaceId: workspace.id } });
    const task = await db.task.create({ data: { projectId: project.id, name: 'Landing page', createdById: client.id } });
    const oldTask = await db.task.create({ data: { projectId: project.id, name: 'Old request', createdById: client.id } });

    const future = new Date(Date.now() + 86_400_000);
    const past = new Date(Date.now() - 86_400_000);
    await db.talentInvitation.createMany({
      data: [
        { taskId: task.id, professionalProfileId: profile.id, invitedById: client.id, expiresAt: future },
        // Expired but not yet marked: must not be listed as waiting.
        { taskId: oldTask.id, professionalProfileId: profile.id, invitedById: client.id, expiresAt: past },
      ],
    });
    const offer = await db.engagement.create({
      data: { taskId: task.id, professionalProfileId: profile.id, clientUserId: client.id, status: 'AWAITING_PROFESSIONAL_ACCEPTANCE', title: 'Onboarding screens', scopeDescription: 'Screens', agreedPrice: 450000, currency: 'NGN' },
    });
    const active = await db.engagement.create({
      data: { taskId: task.id, professionalProfileId: profile.id, clientUserId: client.id, status: 'ACTIVE', title: 'Landing page', scopeDescription: 'Page', agreedPrice: 200000, currency: 'NGN' },
    });
    // One payment per milestone (the schema allows one live payment each).
    const payments = [
      { state: 'RELEASED', amount: 100000, netAmount: 90000 },
      { state: 'FUNDED', amount: 100000, netAmount: 90000 },
      // Failed payments are neither paid nor held.
      { state: 'FAILED', amount: 5000, netAmount: 4500 },
    ] as const;
    for (const [index, payment] of payments.entries()) {
      const milestone = await db.engagementMilestone.create({ data: { engagementId: active.id, title: `Milestone ${index + 1}`, amount: payment.amount } });
      await db.engagementPayment.create({
        data: { engagementId: active.id, milestoneId: milestone.id, amount: payment.amount, platformFee: payment.amount - payment.netAmount, netAmount: payment.netAmount, currency: 'NGN', state: payment.state },
      });
    }

    const home = await getFreelancerHome(pro.id);
    assert.equal(home.needsYou.length, 2);
    assert.deepEqual(home.needsYou.map(({ kind }) => kind), ['offer', 'invitation'], 'offers first');
    assert.equal(home.needsYou[0].href, routes.talentEngagement(offer.id));
    assert.equal(home.counts.activeContracts, 1);
    assert.equal(home.money && new Prisma.Decimal(home.money.paid).toNumber(), 90000);
    assert.equal(home.money && new Prisma.Decimal(home.money.held).toNumber(), 90000);
    assert.ok(home.profile && home.profile.readinessIssues.length > 0, 'a half-filled profile lists what is missing');
  } finally {
    await db.engagement.deleteMany({ where: { clientUserId: client.id } });
    await db.workspace.delete({ where: { id: workspace.id } });
    await db.user.deleteMany({ where: { id: { in: [client.id, pro.id] } } });
  }
});
