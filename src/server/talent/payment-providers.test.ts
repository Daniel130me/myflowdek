import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test, { afterEach } from 'node:test';
import { createPaymentProviderSet } from './payment-providers';
import { FlutterwavePaymentProvider } from './flutterwave.provider';
import { PaystackPaymentProvider } from './paystack.provider';
import { PaymentProviderError, type MarketplacePaymentProvider } from './payment.provider';
import type { PaymentConfig } from './payment-providers';

/*
 * Provider adapters against a fake `fetch`: which provider is chosen, how
 * webhooks are checked, and how each provider's answers are read. No
 * network calls are made.
 */

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Replace fetch with a handler keyed on "METHOD path"; records every call. */
function fakeFetch(routes: Record<string, unknown>) {
  const calls: Array<{ method: string; url: string; body: any }> = [];
  globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const key = Object.keys(routes).find((candidate) => {
      const [m, path] = candidate.split(' ');
      return m === method && url.includes(path);
    });
    if (!key) return new Response(JSON.stringify({ status: 'error', message: 'not found' }), { status: 404 });
    return new Response(JSON.stringify(routes[key]), { status: 200 });
  }) as typeof fetch;
  return calls;
}

/** Payment settings with only the given keys set. */
function config(overrides: Partial<{ preferred: string; paystack: string; flutterwave: string }>): () => Promise<PaymentConfig> {
  return async () => ({
    preferredProvider: overrides.preferred ?? null,
    paystack: { secretKey: overrides.paystack ?? null, webhookSecret: null },
    flutterwave: { secretKey: overrides.flutterwave ?? null, webhookHash: null },
  });
}

const sandboxOff = { id: 'SANDBOX', isConfigured: () => false } as MarketplacePaymentProvider;

test('the active provider follows the chosen one, falling back to one that has keys', async () => {
  const both = { paystack: 'sk_test_example', flutterwave: 'FLWSECK_TEST-example' };

  assert.equal((await createPaymentProviderSet(config({ ...both, preferred: 'paystack' }), sandboxOff).active())?.id, 'PAYSTACK');
  assert.equal((await createPaymentProviderSet(config(both), sandboxOff).active())?.id, 'FLUTTERWAVE', 'Flutterwave first by default');
  assert.equal((await createPaymentProviderSet(config({ ...both, preferred: 'NOT_A_PROVIDER' }), sandboxOff).active())?.id, 'FLUTTERWAVE');

  const set = createPaymentProviderSet(config({ paystack: 'sk_test_example', preferred: 'FLUTTERWAVE' }), sandboxOff);
  assert.equal((await set.active())?.id, 'PAYSTACK', 'a chosen provider without keys is skipped');
  assert.equal(await set.get('FLUTTERWAVE'), null, 'stored records for it wait until its keys are back');

  const none = createPaymentProviderSet(config({}), sandboxOff);
  assert.equal(await none.active(), null, 'no keys and no sandbox: payments are off');
  assert.equal(await none.get('SANDBOX'), null);
});

test('Paystack: webhooks need a valid signature, and amounts come in kobo', async () => {
  const provider = new PaystackPaymentProvider({ secretKey: 'sk_test_example', webhookSecret: null });
  const body = JSON.stringify({ event: 'charge.success', data: { id: 7, reference: 'swm-pay-abc', amount: 5_000_000, currency: 'NGN' } });
  const signature = crypto.createHmac('sha512', 'sk_test_example').update(body).digest('hex');

  assert.equal(await provider.parseWebhook(body, new Headers()), null);
  assert.equal(await provider.parseWebhook(body, new Headers({ 'x-paystack-signature': 'f'.repeat(128) })), null);
  assert.deepEqual(await provider.parseWebhook(body, new Headers({ 'x-paystack-signature': signature })), {
    kind: 'charge_succeeded',
    eventKey: 'charge.success:7',
    eventType: 'charge.success',
    reference: 'swm-pay-abc',
    amount: '50000.00',
    currency: 'NGN',
  });

  const reversed = JSON.stringify({ event: 'transfer.reversed', data: { id: 9, reference: 'swm-payout-abc' } });
  const reversedSignature = crypto.createHmac('sha512', 'sk_test_example').update(reversed).digest('hex');
  assert.equal((await provider.parseWebhook(reversed, new Headers({ 'x-paystack-signature': reversedSignature })))?.kind, 'transfer_failed');
});

test('Flutterwave: the webhook hash must match, and the charge is confirmed with its API', async () => {
  const provider = new FlutterwavePaymentProvider({ secretKey: 'FLWSECK_TEST-example', webhookHash: 'my-secret-hash' });
  // The payload claims more than was paid; only the API's answer counts.
  const body = JSON.stringify({ event: 'charge.completed', data: { id: 123, tx_ref: 'swm-pay-xyz', amount: 999999, currency: 'NGN', status: 'successful' } });

  assert.equal(await provider.parseWebhook(body, new Headers({ 'verif-hash': 'wrong' })), null);

  const calls = fakeFetch({
    'GET /transactions/123/verify': { status: 'success', data: { id: 123, tx_ref: 'swm-pay-xyz', amount: 50000, currency: 'NGN', status: 'successful' } },
  });
  const event = await provider.parseWebhook(body, new Headers({ 'verif-hash': 'my-secret-hash' }));
  assert.deepEqual(event, {
    kind: 'charge_succeeded',
    eventKey: 'charge.completed:123',
    eventType: 'charge.completed',
    reference: 'swm-pay-xyz',
    amount: '50000.00',
    currency: 'NGN',
  });
  assert.equal(calls.length, 1);

  fakeFetch({ 'GET /transactions/124/verify': { status: 'success', data: { id: 124, tx_ref: 'swm-pay-xyz', amount: 50000, currency: 'NGN', status: 'failed' } } });
  const failed = JSON.stringify({ event: 'charge.completed', data: { id: 124 } });
  assert.equal((await provider.parseWebhook(failed, new Headers({ 'verif-hash': 'my-secret-hash' })))?.kind, 'ignored');
});

test('Flutterwave: transfer results come from its API, and payouts need the account number', async () => {
  const provider = new FlutterwavePaymentProvider({ secretKey: 'FLWSECK_TEST-example', webhookHash: 'my-secret-hash' });

  fakeFetch({ 'GET /transfers/55': { status: 'success', data: { id: 55, reference: 'swm-payout-1', status: 'FAILED' } } });
  const event = await provider.parseWebhook(
    JSON.stringify({ event: 'transfer.completed', data: { id: 55, status: 'SUCCESSFUL' } }),
    new Headers({ 'verif-hash': 'my-secret-hash' }),
  );
  assert.equal(event?.kind, 'transfer_failed', "Flutterwave's own record wins over the payload");

  const recipient = { accountCode: 'flw-1', bankCode: '044', accountNumber: null, holderName: 'Ada' };
  await assert.rejects(
    provider.releasePayout({ reference: 'swm-payout-2', recipient, amount: 45000, currency: 'NGN', reason: 'Payout' }),
    PaymentProviderError,
  );

  const calls = fakeFetch({ 'POST /transfers': { status: 'success', data: { id: 56, status: 'NEW' } } });
  const result = await provider.releasePayout({
    reference: 'swm-payout-3',
    recipient: { ...recipient, accountNumber: '0690000031' },
    amount: 45000,
    currency: 'NGN',
    reason: 'Payout',
  });
  assert.equal(result.status, 'PENDING');
  assert.equal(calls[0].body.account_number, '0690000031');
  assert.equal(calls[0].body.reference, 'swm-payout-3');
});

test('Flutterwave: registering an account resolves the holder name and asks to keep the number', async () => {
  const provider = new FlutterwavePaymentProvider({ secretKey: 'FLWSECK_TEST-example', webhookHash: null });

  fakeFetch({ 'POST /accounts/resolve': { status: 'success', data: { account_number: '0690000031', account_name: 'ADA OBI' } } });
  const account = await provider.registerPayoutAccount({ accountNumber: '0690000031', bankCode: '044', holderName: 'Ada', currency: 'NGN' });
  assert.equal(account.accountName, 'ADA OBI');
  assert.equal(account.accountNumberMasked, '******0031');
  assert.equal(account.needsAccountNumberForPayout, true);

  fakeFetch({ 'POST /accounts/resolve': { status: 'error', message: 'Could not resolve', data: null } });
  await assert.rejects(
    provider.registerPayoutAccount({ accountNumber: '0000000000', bankCode: '044', holderName: 'Ada', currency: 'NGN' }),
    PaymentProviderError,
  );
});

test('Flutterwave: no keys means not configured, and calls fail clearly', async () => {
  const provider = new FlutterwavePaymentProvider({ secretKey: null, webhookHash: null });
  assert.equal(provider.isConfigured(), false);
  await assert.rejects(provider.listPayoutBanks('NGN'), /No Flutterwave secret key/);
});
