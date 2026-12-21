import assert from 'node:assert/strict';
import test from 'node:test';

import { canAccessTaskAsExternalProfessional } from '@/server/auth/authorization';
import { db } from '@/server/db/client';
import { acceptEngagement, cancelEngagement, declineEngagement, createDraftEngagement, getEngagementDetail, sendEngagementOffer, submitDeliverable, updateDraftEngagement } from './engagement.service';

test('accepted engagement grants only scoped task access and preserves the internal assignee', async () => {
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const client = await db.user.create({ data: { email: `eng-client-${runId}@example.com`, name: 'Engagement Client' } });
  const internalAssignee = await db.user.create({ data: { email: `eng-member-${runId}@example.com`, name: 'Internal Assignee' } });
  const professional = await db.user.create({ data: { email: `eng-pro-${runId}@example.com`, name: 'External Professional' } });
  const profile = await db.professionalProfile.create({
    data: {
      userId: professional.id,
      slug: `eng-pro-${runId}`,
      professionalTitle: 'External Engineer',
      status: 'PUBLISHED',
      visibility: 'FLOWDEK_USERS',
    },
  });
  const workspace = await db.workspace.create({
    data: {
      name: 'Engagement Access Test',
      slug: `eng-access-${runId}`,
      members: {
        create: [
          { userId: client.id, role: 'OWNER' },
          { userId: internalAssignee.id, role: 'MEMBER' },
        ],
      },
    },
  });
  const project = await db.project.create({
    data: {
      name: 'Engagement Access Project',
      ownerId: client.id,
      workspaceId: workspace.id,
      members: {
        create: [
          { userId: client.id, role: 'OWNER' },
          { userId: internalAssignee.id, role: 'MEMBER' },
        ],
      },
    },
  });
  const task = await db.task.create({
    data: {
      projectId: project.id,
      name: 'Scoped external task',
      createdById: client.id,
      assigneeId: internalAssignee.id,
    },
  });
  const engagement = await db.engagement.create({
    data: {
      taskId: task.id,
      professionalProfileId: profile.id,
      clientUserId: client.id,
      status: 'AWAITING_PROFESSIONAL_ACCEPTANCE',
      title: 'Scoped contract',
      scopeDescription: 'Complete only the explicitly contracted task scope.',
      agreedPrice: 100_000,
      currency: 'NGN',
    },
  });

  try {
    const draftInput = { taskId: task.id, professionalProfileId: profile.id, title: 'Eligibility test', scopeDescription: 'Verify professional eligibility before contracting.', agreedPrice: 100_000, currency: 'NGN' };
    for (const status of ['DRAFT', 'SUSPENDED'] as const) {
      await db.professionalProfile.update({ where: { id: profile.id }, data: { status } });
      await assert.rejects(createDraftEngagement(client.id, draftInput), /Professional profile is not published/);
    }
    await db.professionalProfile.update({ where: { id: profile.id }, data: { status: 'PUBLISHED', visibility: 'PRIVATE' } });
    // A hidden profile can't be hired, and the error doesn't reveal it exists.
    await assert.rejects(createDraftEngagement(client.id, draftInput), /Professional profile not found/);
    await db.professionalProfile.update({ where: { id: profile.id }, data: { visibility: 'FLOWDEK_USERS' } });
    // An ordinary project member can't hire on the project's behalf.
    await assert.rejects(createDraftEngagement(internalAssignee.id, draftInput), /owner or admin can hire/);
    assert.equal(await canAccessTaskAsExternalProfessional(professional.id, task.id), false);

    const draft = await createDraftEngagement(client.id, draftInput);
    await assert.rejects(updateDraftEngagement(client.id, draft.id, { currency: 'USD' }), /cannot be funded/);
    await assert.rejects(sendEngagementOffer(client.id, draft.id, { currency: 'USD' }), /cannot be funded/);
    await db.engagement.update({ where: { id: draft.id }, data: { currency: 'USD' } });
    await assert.rejects(sendEngagementOffer(client.id, draft.id), /cannot be funded/);
    const repaired = await updateDraftEngagement(client.id, draft.id, { currency: 'NGN' });
    assert.equal(repaired.currency, 'NGN');
    assert.equal(repaired.status, 'DRAFT');
    await db.engagement.delete({ where: { id: draft.id } });

    // Competing responses must produce exactly one terminal transition and activity.
    const competing = await db.engagement.create({
      data: {
        taskId: task.id,
        professionalProfileId: profile.id,
        clientUserId: client.id,
        status: 'AWAITING_PROFESSIONAL_ACCEPTANCE',
        title: 'Concurrent response test',
        scopeDescription: 'Verify that only one offer response wins.',
        agreedPrice: 100_000,
        currency: 'NGN',
      },
    });
    const responses = await Promise.allSettled([
      acceptEngagement(professional.id, competing.id),
      declineEngagement(professional.id, competing.id),
    ]);
    assert.equal(responses.filter((response) => response.status === 'fulfilled').length, 1);
    const finalOffer = await db.engagement.findUniqueOrThrow({ where: { id: competing.id } });
    assert.equal(finalOffer.status, responses[0].status === 'fulfilled' ? 'ACTIVE' : 'CANCELLED');
    const responseActivities = await db.engagementActivity.findMany({
      where: { engagementId: competing.id, type: { in: ['ACCEPTED', 'OFFER_DECLINED'] } },
    });
    assert.equal(responseActivities.length, 1);
    assert.equal(responseActivities[0].type, finalOffer.status === 'ACTIVE' ? 'ACCEPTED' : 'OFFER_DECLINED');
    await db.engagement.delete({ where: { id: competing.id } });

    const accepted = await acceptEngagement(professional.id, engagement.id);
    assert.equal(accepted.status, 'ACTIVE');
    assert.equal(await canAccessTaskAsExternalProfessional(professional.id, task.id), true);

    const persistedTask = await db.task.findUniqueOrThrow({
      where: { id: task.id },
      select: { assigneeId: true },
    });
    assert.equal(persistedTask.assigneeId, internalAssignee.id);
    assert.equal(
      await db.projectMember.findUnique({
        where: { projectId_userId: { projectId: project.id, userId: professional.id } },
      }),
      null,
    );

    const other = await createDraftEngagement(client.id, {
      ...draftInput, milestones: [{ title: 'Other milestone', amount: 100_000 }],
    });
    const foreignMilestone = await db.engagementMilestone.findFirstOrThrow({ where: { engagementId: other.id } });
    const ownMilestone = await db.engagementMilestone.create({
      data: { engagementId: engagement.id, title: 'Own milestone', amount: 100_000, sortOrder: 0, status: 'PENDING' },
    });
    await assert.rejects(submitDeliverable(professional.id, engagement.id, {
      title: 'Foreign milestone deliverable', milestoneId: foreignMilestone.id,
    }), /Milestone not found in this engagement/);
    assert.equal(await db.engagementDeliverable.count({ where: { engagementId: engagement.id } }), 0);
    await submitDeliverable(professional.id, engagement.id, {
      title: 'Own milestone deliverable', milestoneId: ownMilestone.id,
    });
    assert.equal(await db.engagementDeliverable.count({ where: { engagementId: engagement.id, milestoneId: ownMilestone.id } }), 1);
    await db.engagement.delete({ where: { id: other.id } });

    const detail = await getEngagementDetail(professional.id, engagement.id);
    assert.equal(detail.id, engagement.id);

    await cancelEngagement(professional.id, engagement.id, { reason: 'Contract ended during access test.' });
    assert.equal(await canAccessTaskAsExternalProfessional(professional.id, task.id), false);
  } finally {
    await db.workspace.delete({ where: { id: workspace.id } });
    await db.user.deleteMany({ where: { id: { in: [client.id, internalAssignee.id, professional.id] } } });
  }
});
