import assert from 'node:assert/strict';
import test from 'node:test';
import { db } from '@/server/db/client';
import { cancelEngagement } from './engagement.service';
import { DisputeService } from './dispute.service';
import { PaymentService, clientMayRefundDirectly } from './payment.service';
import { singleProviderSet } from './payment-providers';
import {
  PaymentProviderError,
  minorToMajorString,
  type MarketplacePaymentProvider,
  type PayoutTransferInput,
} from './payment.provider';

/*
 * Escrow rules end to end against the test database: money is held after
 * payment, released only by the client (or an admin in a dispute), refunded
 * only before work is handed in (or by the professional, or an admin), and
 * a failed bank transfer puts the money back on hold.
 */

const SIGNED = new Headers({ 'x-test-signature': 'ok' });

/** Provider double. `needsNumber` makes it behave like Flutterwave at payout. */
function createProvider(options: { needsNumber?: boolean } = {}) {
  const controls = {
    payoutStatus: 'SUCCESS' as 'SUCCESS' | 'PENDING' | 'FAILED',
    payoutError: null as Error | null,
    payouts: [] as PayoutTransferInput[],
    refunds: 0,
  };
  const provider: MarketplacePaymentProvider = {
    id: 'FLUTTERWAVE',
    isConfigured: () => true,
    async listPayoutBanks() {
      return [{ code: '044', name: 'Access Bank' }];
    },
    async registerPayoutAccount(input) {
      return {
        accountCode: `test-${Math.random().toString(36).slice(2)}`,
        accountNumberMasked: `******${input.accountNumber.slice(-4)}`,
        accountName: 'ADA OBI',
        needsAccountNumberForPayout: Boolean(options.needsNumber),
      };
    },
    async initializeCheckout() {
      return { checkoutUrl: 'https://checkout.invalid/pay' };
    },
    async parseWebhook(rawBody, headers) {
      if (headers.get('x-test-signature') !== 'ok') return null;
      const payload = JSON.parse(rawBody);
      const eventKey = `${payload.event}:${payload.data.id}`;
      if (payload.event === 'charge.success') {
        return {
          kind: 'charge_succeeded', eventKey, eventType: payload.event,
          reference: payload.data.reference, amount: minorToMajorString(payload.data.amount), currency: payload.data.currency,
        };
      }
      return {
        kind: payload.event === 'transfer.success' ? 'transfer_succeeded' : 'transfer_failed',
        eventKey, eventType: payload.event, reference: payload.data.reference,
      };
    },
    async releasePayout(input) {
      controls.payouts.push(input);
      if (controls.payoutError) throw controls.payoutError;
      return { status: controls.payoutStatus };
    },
    async processRefund(input) {
      controls.refunds += 1;
      return { refundReference: `refund-${input.providerReference}`, status: 'APPROVED' };
    },
  };
  return { provider, controls, service: new PaymentService(singleProviderSet(provider)) };
}

/** A client, a professional with a bank account, and an active one-milestone contract. */
async function createContract(service: PaymentService) {
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const client = await db.user.create({ data: { email: `escrow-client-${runId}@example.com`, name: 'Escrow Client' } });
  const pro = await db.user.create({ data: { email: `escrow-pro-${runId}@example.com`, name: 'Escrow Pro' } });
  const admin = await db.user.create({ data: { email: `escrow-admin-${runId}@example.com`, name: 'Admin', platformRole: 'SUPER_ADMIN' } });
  const profile = await db.professionalProfile.create({ data: { userId: pro.id, slug: `escrow-${runId}`, status: 'PUBLISHED' } });
  const workspace = await db.workspace.create({
    data: { name: 'Escrow WS', slug: `escrow-ws-${runId}`, members: { create: { userId: client.id, role: 'OWNER' } } },
  });
  const project = await db.project.create({
    data: { name: 'Escrow', ownerId: client.id, workspaceId: workspace.id, members: { create: { userId: client.id, role: 'OWNER' } } },
  });
  const task = await db.task.create({ data: { projectId: project.id, name: 'Escrow task', createdById: client.id } });
  const engagement = await db.engagement.create({
    data: {
      taskId: task.id, clientUserId: client.id, professionalProfileId: profile.id,
      title: 'Escrow contract', scopeDescription: 'Escrow rules test.', agreedPrice: 20000, currency: 'NGN', status: 'ACTIVE',
    },
  });
  const milestone = await db.engagementMilestone.create({
    data: { engagementId: engagement.id, title: 'First part', amount: 20000, status: 'PENDING' },
  });
  await service.saveProfessionalPaymentAccount(pro.id, { bankCode: '044', accountNumber: '0690000031', currency: 'NGN' });

  /** Pay the milestone in and confirm it by webhook: the money is now held. */
  async function fund() {
    const { payment, transactionReference } = await service.initializeEngagementPayment(client.id, engagement.id, {
      milestoneId: milestone.id, currency: 'NGN',
    });
    await service.handleWebhookEvent('FLUTTERWAVE', JSON.stringify({
      event: 'charge.success',
      data: { id: `charge-${payment.id}`, reference: transactionReference, amount: 2_000_000, currency: 'NGN' },
    }), SIGNED);
    return payment.id;
  }

  async function cleanup() {
    await db.professionalPayout.deleteMany({ where: { professionalProfileId: profile.id } });
    await db.workspace.delete({ where: { id: workspace.id } });
    await db.refund.deleteMany({ where: { requestedById: { in: [client.id, pro.id, admin.id] } } });
    await db.engagementPayment.deleteMany({ where: { engagementId: engagement.id } });
    await db.user.deleteMany({ where: { id: { in: [client.id, pro.id, admin.id] } } });
  }

  return { client, pro, admin, engagement, milestone, fund, cleanup };
}

const paymentState = async (id: string) => (await db.engagementPayment.findUniqueOrThrow({ where: { id } })).state;

test('clientMayRefundDirectly: only before work is handed in, never in a dispute', () => {
  const at = (engagementStatus: string, milestoneStatus: string | null) => ({
    engagement: { status: engagementStatus },
    milestone: milestoneStatus ? { status: milestoneStatus as 'PENDING' } : null,
  });
  assert.equal(clientMayRefundDirectly(at('ACTIVE', 'PENDING')), true);
  assert.equal(clientMayRefundDirectly(at('ACTIVE', 'SUBMITTED')), false);
  assert.equal(clientMayRefundDirectly(at('ACTIVE', 'APPROVED')), false);
  assert.equal(clientMayRefundDirectly(at('ACTIVE', 'REJECTED')), false, 'a revision request means work was handed in');
  assert.equal(clientMayRefundDirectly(at('DISPUTED', 'PENDING')), false);
  assert.equal(clientMayRefundDirectly(at('ACTIVE', null)), true, 'a whole-contract payment before submission');
  assert.equal(clientMayRefundDirectly(at('WORK_SUBMITTED', null)), false);
});

test('refunds: the client is stopped once work is submitted; the professional can always return it', async () => {
  const { service, controls } = createProvider();
  const contract = await createContract(service);
  try {
    const paymentId = await contract.fund();
    assert.equal(await paymentState(paymentId), 'FUNDED');

    await db.engagementMilestone.update({ where: { id: contract.milestone.id }, data: { status: 'SUBMITTED' } });
    await assert.rejects(
      service.requestOrProcessRefund(contract.client.id, { paymentId, reason: 'Changed my mind' }),
      /open a dispute/i,
    );
    assert.equal(await paymentState(paymentId), 'FUNDED');

    // A stranger can't touch it.
    await assert.rejects(
      service.requestOrProcessRefund(contract.admin.id, { paymentId, reason: 'Not mine to refund' }),
      (error: { status?: number }) => error.status === 403,
    );

    await service.requestOrProcessRefund(contract.pro.id, { paymentId, reason: 'Returning the payment' });
    assert.equal(await paymentState(paymentId), 'REFUNDED');
    assert.equal(controls.refunds, 1);
    const notice = await db.notification.findFirst({ where: { userId: contract.client.id, type: 'talent_payment_refunded' } });
    assert.ok(notice, 'the client hears the money is coming back');
  } finally {
    await contract.cleanup();
  }
});

test('cancelling is blocked while money is held', async () => {
  const { service } = createProvider();
  const contract = await createContract(service);
  try {
    await contract.fund();
    await assert.rejects(
      cancelEngagement(contract.client.id, contract.engagement.id, { reason: 'No longer needed' }),
      /still held/i,
    );
  } finally {
    await contract.cleanup();
  }
});

test('a payout keeps the account number encrypted and uses it only for the transfer', async () => {
  const { service, controls } = createProvider({ needsNumber: true });
  const contract = await createContract(service);
  try {
    const account = await db.professionalPaymentAccount.findFirstOrThrow({ where: { professionalProfile: { userId: contract.pro.id } } });
    assert.ok(account.accountNumberEncrypted);
    assert.ok(!account.accountNumberEncrypted.includes('0690000031'), 'never stored in plain text');
    const shown = await service.getProfessionalPaymentAccount(contract.pro.id);
    assert.ok(shown && !('accountNumberEncrypted' in shown), 'never sent to the browser');

    const paymentId = await contract.fund();
    await db.engagementMilestone.update({ where: { id: contract.milestone.id }, data: { status: 'APPROVED' } });
    await service.releaseMilestonePayment(contract.client.id, paymentId);
    assert.equal(controls.payouts[0]?.recipient.accountNumber, '0690000031');
    assert.equal(await paymentState(paymentId), 'RELEASED');
  } finally {
    await contract.cleanup();
  }
});

test('a transfer that fails later puts the money back on hold and tells both sides', async () => {
  const { service, controls } = createProvider();
  const contract = await createContract(service);
  try {
    const paymentId = await contract.fund();
    await db.engagementMilestone.update({ where: { id: contract.milestone.id }, data: { status: 'APPROVED' } });

    controls.payoutStatus = 'PENDING';
    await service.releaseMilestonePayment(contract.client.id, paymentId);
    assert.equal(await paymentState(paymentId), 'RELEASE_PENDING');
    const reference = controls.payouts[0].reference;

    // Event ids are unique per delivery, as a provider's are.
    const failed = { event: 'transfer.failed', data: { id: `${reference}-failed`, reference } };
    await service.handleWebhookEvent('FLUTTERWAVE', JSON.stringify(failed), SIGNED);
    assert.equal(await paymentState(paymentId), 'FUNDED');
    const payout = await db.professionalPayout.findUniqueOrThrow({ where: { providerReference: reference } });
    assert.equal(payout.status, 'FAILED');
    assert.ok(await db.notification.findFirst({ where: { userId: contract.pro.id, type: 'talent_payout_failed' } }));
    assert.ok(await db.notification.findFirst({ where: { userId: contract.client.id, type: 'talent_payout_failed_client' } }));

    // A late "success" for the same failed transfer changes nothing.
    await service.handleWebhookEvent('FLUTTERWAVE', JSON.stringify({ event: 'transfer.success', data: { id: `${reference}-late-success`, reference } }), SIGNED);
    assert.equal(await paymentState(paymentId), 'FUNDED');

    // Released again, this time it settles by webhook.
    await service.releaseMilestonePayment(contract.client.id, paymentId);
    const second = controls.payouts[1].reference;
    await service.handleWebhookEvent('FLUTTERWAVE', JSON.stringify({ event: 'transfer.success', data: { id: `${second}-success`, reference: second } }), SIGNED);
    assert.equal(await paymentState(paymentId), 'RELEASED');
  } finally {
    await contract.cleanup();
  }
});

test('a payout the provider refuses leaves the money held', async () => {
  const { service, controls } = createProvider();
  const contract = await createContract(service);
  try {
    const paymentId = await contract.fund();
    await db.engagementMilestone.update({ where: { id: contract.milestone.id }, data: { status: 'APPROVED' } });
    controls.payoutError = new PaymentProviderError('FLUTTERWAVE', 'Insufficient balance');
    await assert.rejects(service.releaseMilestonePayment(contract.client.id, paymentId), /still held/i);
    assert.equal(await paymentState(paymentId), 'FUNDED');

    // No answer at all (timeout): the transfer may have gone, so it stays pending.
    controls.payoutError = new Error('network timeout');
    await assert.rejects(service.releaseMilestonePayment(contract.client.id, paymentId), /isn't confirmed yet/i);
    assert.equal(await paymentState(paymentId), 'RELEASE_PENDING');
  } finally {
    await contract.cleanup();
  }
});

test('an admin decides a dispute: held money goes to the professional and the contract completes', async () => {
  const { service } = createProvider();
  const disputes = new DisputeService(service);
  const contract = await createContract(service);
  try {
    const paymentId = await contract.fund();
    await assert.rejects(
      disputes.resolveDispute(contract.admin.id, contract.engagement.id, { outcome: 'PAY_PROFESSIONAL', note: 'Work delivered.' }),
      /not in dispute/i,
    );

    await db.engagement.update({ where: { id: contract.engagement.id }, data: { status: 'DISPUTED', disputedAt: new Date() } });
    // In a dispute the client can't pull the money back.
    await assert.rejects(service.requestOrProcessRefund(contract.client.id, { paymentId, reason: 'Want it back' }), /in dispute/i);

    const open = await disputes.listOpenDisputes();
    assert.equal(open.find((d) => d.id === contract.engagement.id)?.heldAmount, 20000);

    const result = await disputes.resolveDispute(contract.admin.id, contract.engagement.id, {
      outcome: 'PAY_PROFESSIONAL',
      note: 'The work matches the brief.',
    });
    assert.equal(result.status, 'COMPLETED');
    assert.equal(await paymentState(paymentId), 'RELEASED');
    assert.ok(await db.notification.findFirst({ where: { userId: contract.client.id, type: 'talent_dispute_resolved' } }));

    await assert.rejects(
      disputes.resolveDispute(contract.admin.id, contract.engagement.id, { outcome: 'REFUND_CLIENT', note: 'Second try.' }),
      /not in dispute/i,
    );
  } finally {
    await contract.cleanup();
  }
});

test('an admin can refund the client in a dispute; the contract is cancelled', async () => {
  const { service, controls } = createProvider();
  const disputes = new DisputeService(service);
  const contract = await createContract(service);
  try {
    const paymentId = await contract.fund();
    await db.engagement.update({ where: { id: contract.engagement.id }, data: { status: 'DISPUTED', disputedAt: new Date() } });
    const result = await disputes.resolveDispute(contract.admin.id, contract.engagement.id, {
      outcome: 'REFUND_CLIENT',
      note: 'Nothing was delivered.',
    });
    assert.equal(result.status, 'CANCELLED');
    assert.equal(await paymentState(paymentId), 'REFUNDED');
    assert.equal(controls.refunds, 1);
  } finally {
    await contract.cleanup();
  }
});
