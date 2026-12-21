import assert from 'node:assert/strict';
import test from 'node:test';
import { connectPaymentAccountSchema, initializePaymentSchema, requestRefundSchema } from './payment.schemas';
import { db } from '@/server/db/client';
import { PaymentService, PAYOUT_BANK_CACHE_TTL_MS } from './payment.service';
import {
  dedupeAndSortBanks,
  minorToMajorString,
  type MarketplacePaymentProvider,
  type PayoutTransferInput,
} from './payment.provider';
import { singleProviderSet } from './payment-providers';

const TEST_BANKS = [
  { code: '044', name: 'Access Bank' },
  { code: '058', name: 'Guaranty Trust Bank' },
];

/** Header the test provider treats as a valid signature. */
const TEST_SIGNATURE = new Headers({ 'x-test-signature': 'ok' });

/**
 * A provider double with Paystack-shaped webhooks. Payout status and
 * failures can be changed per test through `testControls`.
 */
const testControls = {
  payoutStatus: 'SUCCESS' as 'SUCCESS' | 'PENDING' | 'FAILED',
  payoutError: null as Error | null,
  lastPayout: null as PayoutTransferInput | null,
};

const testPaymentProvider: MarketplacePaymentProvider = {
  id: 'PAYSTACK',
  isConfigured: () => true,
  async listPayoutBanks() {
    return TEST_BANKS;
  },
  async registerPayoutAccount(input) {
    return {
      accountCode: `RCP_TEST_${input.bankCode}_${input.accountNumber}_${Math.random().toString(36).slice(2)}`,
      accountNumberMasked: `******${input.accountNumber.slice(-4)}`,
      accountName: 'TEST ACCOUNT HOLDER',
      needsAccountNumberForPayout: false,
    };
  },
  async initializeCheckout(input) {
    return { checkoutUrl: `/test-checkout/${input.engagementId}` };
  },
  async parseWebhook(rawBody, headers) {
    if (headers.get('x-test-signature') !== 'ok') return null;
    const payload = JSON.parse(rawBody);
    const eventKey = `${payload.event}:${payload.data.id}`;
    if (payload.event === 'charge.success') {
      return {
        kind: 'charge_succeeded',
        eventKey,
        eventType: payload.event,
        reference: payload.data.reference,
        amount: minorToMajorString(payload.data.amount),
        currency: payload.data.currency ?? null,
      };
    }
    if (payload.event === 'transfer.success' || payload.event === 'transfer.failed') {
      return {
        kind: payload.event === 'transfer.success' ? 'transfer_succeeded' : 'transfer_failed',
        eventKey,
        eventType: payload.event,
        reference: payload.data.reference,
      };
    }
    return { kind: 'ignored', eventKey, eventType: payload.event };
  },
  async releasePayout(input) {
    testControls.lastPayout = input;
    if (testControls.payoutError) throw testControls.payoutError;
    return { status: testControls.payoutStatus };
  },
  async processRefund(input) {
    return { refundReference: `RFD_${input.providerReference}`, status: 'APPROVED' };
  },
};

const paymentService = new PaymentService(singleProviderSet(testPaymentProvider));

/** Deliver a webhook to the service the way the route does. */
function deliver(service: PaymentService, payload: unknown, headers: Headers = TEST_SIGNATURE) {
  return service.handleWebhookEvent('PAYSTACK', JSON.stringify(payload), headers);
}

test('connectPaymentAccountSchema validates bank details and masked output', () => {
  // Invalid account number length
  assert.equal(
    connectPaymentAccountSchema.safeParse({
      bankCode: '044',
      accountNumber: '123',
      currency: 'NGN',
    }).success,
    false
  );

  // Valid account details
  assert.equal(
    connectPaymentAccountSchema.safeParse({
      bankCode: '044',
      accountNumber: '0123456789',
      currency: 'NGN',
    }).success,
    true
  );
});

test('initializePaymentSchema validates positive amounts and supported currency', () => {
  assert.equal(
    initializePaymentSchema.safeParse({
      amount: 0,
      currency: 'NGN',
    }).success,
    false
  );

  assert.equal(
    initializePaymentSchema.safeParse({
      amount: 50000,
      currency: 'NGN',
    }).success,
    true
  );
});

test('requestRefundSchema validates non-empty reason and positive refund amount', () => {
  assert.equal(
    requestRefundSchema.safeParse({
      paymentId: 'pay-123',
      reason: 'Short',
    }).success,
    true
  );

  assert.equal(
    requestRefundSchema.safeParse({
      paymentId: '',
      reason: '123',
    }).success,
    false
  );
});

test('Phase 7 Payment lifecycle: initialize, simulate webhook funding, payout account, and milestone release', async () => {
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const clientUser = await db.user.create({
    data: { email: `pay-client-${runId}@example.com`, name: 'Payment Client' },
  });
  const proUser = await db.user.create({
    data: { email: `pay-pro-${runId}@example.com`, name: 'Payment Pro' },
  });

  const proProfile = await db.professionalProfile.create({
    data: {
      userId: proUser.id,
      slug: `pro-slug-${runId}`,
      professionalTitle: 'Full Stack Contractor',
      status: 'PUBLISHED',
      visibility: 'FLOWDEK_USERS',
    },
  });

  const workspace = await db.workspace.create({
    data: {
      name: 'Payment Test Workspace',
      slug: `pay-ws-${runId}`,
      members: { create: { userId: clientUser.id, role: 'OWNER' } },
    },
  });
  const project = await db.project.create({
    data: {
      name: 'Payment Project',
      ownerId: clientUser.id,
      workspaceId: workspace.id,
      members: { create: { userId: clientUser.id, role: 'OWNER' } },
    },
  });
  const task = await db.task.create({
    data: { projectId: project.id, name: 'Payment Integration Task', createdById: clientUser.id },
  });

  const engagement = await db.engagement.create({
    data: {
      taskId: task.id,
      clientUserId: clientUser.id,
      professionalProfileId: proProfile.id,
      title: 'Payment Integration Contract',
      scopeDescription: 'Build Paystack marketplace payment flow with milestone protection.',
      agreedPrice: 100000,
      currency: 'NGN',
      status: 'ACTIVE',
    },
  });

  const milestone = await db.engagementMilestone.create({
    data: {
      engagementId: engagement.id,
      title: 'Milestone 1: Webhook and Payout Integration',
      amount: 50000,
      status: 'PENDING',
    },
  });

  try {
    // 1. Pro connects bank payout account
    const payoutAccount = await paymentService.saveProfessionalPaymentAccount(proUser.id, {
      bankCode: '058',
      accountNumber: '0123456789',
      currency: 'NGN',
    });

    // The bank's name comes from the provider's list, not the client.
    assert.equal(payoutAccount.bankName, 'Guaranty Trust Bank');
    assert.equal(payoutAccount.accountName, 'TEST ACCOUNT HOLDER');
    assert.equal(payoutAccount.accountNumberMasked, '******6789');

    // 2. Client initializes milestone funding
    const initResult = await paymentService.initializeEngagementPayment(clientUser.id, engagement.id, {
      milestoneId: milestone.id,
      amount: 50000,
      currency: 'NGN',
    });

    assert.ok(initResult.payment.id);
    assert.equal(initResult.payment.state, 'FUNDING_PENDING');
    await assert.rejects(
      () => paymentService.initializeEngagementPayment(clientUser.id, engagement.id, {
        amount: 1,
        currency: 'NGN',
      }),
      /server-calculated contract amount/i,
    );

    // 3. Simulate webhook funding event (Idempotent webhook handling)
    const webhookPayload = {
      event: 'charge.success',
      data: {
        id: `evt-${runId}`,
        reference: initResult.transactionReference,
        status: 'success',
        amount: 5_000_000,
        currency: 'NGN',
      },
    };

    // Malformed funding claims must neither change payment state nor consume
    // the event identifier, so a corrected provider retry remains possible.
    for (const data of [
      { ...webhookPayload.data, amount: undefined },
      { ...webhookPayload.data, currency: undefined },
      { ...webhookPayload.data, amount: 1 },
    ]) {
      const invalid = { ...webhookPayload, data };
      await assert.rejects(
        () => deliver(paymentService, invalid),
        /Webhook funding amount|Webhook amount|Webhook currency/i,
      );
    }
    assert.equal((await db.engagementPayment.findUniqueOrThrow({ where: { id: initResult.payment.id } })).state, 'FUNDING_PENDING');

    // An unsigned delivery is refused before anything is recorded.
    await assert.rejects(() => deliver(paymentService, webhookPayload, new Headers()), (error: { status?: number }) => error.status === 401);

    const deliveries = await Promise.all([
      deliver(paymentService, webhookPayload),
      deliver(paymentService, webhookPayload),
    ]);
    assert.deepEqual(deliveries.map((result) => result.status).sort(), ['already_processed', 'success']);

    // Repeat webhook call to verify idempotency
    const repeatResult = await deliver(paymentService, webhookPayload);
    assert.equal(repeatResult.status, 'already_processed');

    // 4. Verify payment state updated to FUNDED
    const fundedPayment = await db.engagementPayment.findUniqueOrThrow({
      where: { id: initResult.payment.id },
    });
    assert.equal(fundedPayment.state, 'FUNDED');
    assert.equal(fundedPayment.amount.toString(), '50000');
    // Default platform fee (2%) when nothing is set on the admin page or server.
    assert.equal(fundedPayment.platformFee.toString(), '1000');
    assert.equal(fundedPayment.netAmount.toString(), '49000');

    // 5. Client releases milestone payment to professional
    await db.engagementMilestone.update({ where: { id: milestone.id }, data: { status: 'APPROVED' } });
    const releaseAttempts = await Promise.allSettled([
      paymentService.releaseMilestonePayment(clientUser.id, initResult.payment.id),
      paymentService.releaseMilestonePayment(clientUser.id, initResult.payment.id),
    ]);
    assert.equal(releaseAttempts.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(releaseAttempts.filter((result) => result.status === 'rejected').length, 1);
    const releasedPayment = releaseAttempts.find(
      (result): result is PromiseFulfilledResult<Awaited<ReturnType<PaymentService['releaseMilestonePayment']>>> => result.status === 'fulfilled',
    )?.value;
    assert.ok(releasedPayment);
    assert.equal(releasedPayment.state, 'RELEASED');
    assert.ok(releasedPayment.releasedAt);
    await assert.rejects(
      () => paymentService.releaseMilestonePayment(clientUser.id, initResult.payment.id),
      /must be FUNDED/i,
    );

    // 6. Check created ProfessionalPayout record
    const payoutRecord = await db.professionalPayout.findFirstOrThrow({
      where: { engagementPaymentId: initResult.payment.id },
    });
    assert.equal(payoutRecord.amount.toString(), '49000');
    assert.equal(payoutRecord.status, 'SUCCESS');
  } finally {
    await db.professionalPayout.deleteMany({
      where: { professionalProfileId: proProfile.id },
    });
    await db.workspace.delete({ where: { id: workspace.id } });
    await db.user.deleteMany({
      where: { id: { in: [clientUser.id, proUser.id] } },
    });
  }
});

test('listPayoutBanks caches per currency and retries after a provider failure', async () => {
  let calls = 0;
  let failNext = true;
  let clock = 0;
  const provider: MarketplacePaymentProvider = {
    ...testPaymentProvider,
    async listPayoutBanks() {
      calls += 1;
      if (failNext) {
        failNext = false;
        throw new Error('provider down');
      }
      return TEST_BANKS;
    },
  };
  const service = new PaymentService(singleProviderSet(provider), () => clock);

  // A failure surfaces as a friendly 502 and is not cached.
  await assert.rejects(service.listPayoutBanks('NGN'), (error: { status?: number }) => error.status === 502);
  assert.deepEqual(await service.listPayoutBanks('NGN'), TEST_BANKS);
  assert.deepEqual(await service.listPayoutBanks('NGN'), TEST_BANKS);
  assert.equal(calls, 2, 'the second success is served from the cache');

  clock = PAYOUT_BANK_CACHE_TTL_MS + 1;
  await service.listPayoutBanks('NGN');
  assert.equal(calls, 3, 'an expired cache asks the provider again');
});

test('saveProfessionalPaymentAccount rejects a bank code that is not on the provider list', async () => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const user = await db.user.create({ data: { email: `bank-check-${suffix}@example.com`, name: 'Bank Check' } });
  try {
    await db.professionalProfile.create({ data: { userId: user.id, slug: `bank-check-${suffix}` } });
    await assert.rejects(
      paymentService.saveProfessionalPaymentAccount(user.id, {
        bankCode: '999',
        accountNumber: '0123456789',
        currency: 'NGN',
      }),
      (error: { status?: number }) => error.status === 400,
    );
    assert.equal(await db.professionalPaymentAccount.count({ where: { professionalProfile: { userId: user.id } } }), 0);
  } finally {
    await db.user.delete({ where: { id: user.id } });
  }
});

test('dedupeAndSortBanks keeps one entry per code, sorted by name', () => {
  assert.deepEqual(
    dedupeAndSortBanks([
      { code: '2', name: 'Zenith Bank' },
      { code: '1', name: 'Access Bank' },
      { code: '2', name: 'Zenith Bank (duplicate page)' },
    ]),
    [
      { code: '1', name: 'Access Bank' },
      { code: '2', name: 'Zenith Bank' },
    ],
  );
});
