import assert from 'node:assert/strict';
import test from 'node:test';
import { db } from '@/server/db/client';
import {
  DEFAULT_PLATFORM_FEE_PERCENT,
  PlatformSettingsService,
  updatePlatformSettingsSchema,
} from './platform-settings';

/*
 * Platform settings against the test database. These tests only write the
 * payment-provider rows (never the fee), so payment tests running at the
 * same time keep the default fee.
 */

const KEY = 'FLWSECK_TEST-abcdef1234567890';
const TOUCHED_KEYS = ['flutterwaveSecretKey', 'flutterwaveWebhookHash', 'paymentProvider'];

async function withAdmin(run: (adminId: string, service: PlatformSettingsService) => Promise<void>) {
  const admin = await db.user.create({
    data: { email: `settings-admin-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`, platformRole: 'SUPER_ADMIN' },
  });
  const service = new PlatformSettingsService(() => ({ FLUTTERWAVE_SECRET_KEY: 'FLWSECK_TEST-from-server-env', NODE_ENV: 'test' }));
  try {
    await db.platformSetting.deleteMany({ where: { key: { in: TOUCHED_KEYS } } });
    await run(admin.id, service);
  } finally {
    await db.platformSetting.deleteMany({ where: { key: { in: TOUCHED_KEYS } } });
    await db.auditLog.deleteMany({ where: { userId: admin.id } });
    await db.user.delete({ where: { id: admin.id } });
  }
}

test('the admin form refuses public keys, short hashes and typo fees', () => {
  const rejects = (input: unknown) => assert.equal(updatePlatformSettingsSchema.safeParse(input).success, false, JSON.stringify(input));
  rejects({ flutterwaveSecretKey: 'FLWPUBK_TEST-abcdef1234567890' });
  rejects({ paystackSecretKey: 'pk_test_abcdef1234567890' });
  rejects({ flutterwaveWebhookHash: 'short' });
  rejects({ platformFeePercent: 31 });
  rejects({ platformFeePercent: -1 });
  rejects({ paymentProvider: 'STRIPE' });
  rejects({});
  rejects({ somethingElse: 'x' });
  assert.equal(updatePlatformSettingsSchema.safeParse({ platformFeePercent: '2.5', paymentProvider: 'FLUTTERWAVE' }).success, true);
  assert.equal(updatePlatformSettingsSchema.safeParse({ flutterwaveSecretKey: null }).success, true, 'null goes back to the server value');
});

test('values fall back from the admin page to the server setting to the default', async () => {
  await withAdmin(async (_adminId, service) => {
    const resolved = await service.resolve();
    assert.equal(resolved.flutterwaveSecretKey, 'FLWSECK_TEST-from-server-env');
    assert.equal(resolved.platformFeePercent, DEFAULT_PLATFORM_FEE_PERCENT);
    assert.equal(resolved.paystackSecretKey, null);
    const view = await service.view();
    assert.equal(view.find((setting) => setting.key === 'flutterwaveSecretKey')?.source, 'server');
    assert.equal(view.find((setting) => setting.key === 'platformFeePercent')?.source, 'default');
  });
});

test('a saved key is encrypted at rest, shown only by its last characters, and kept out of the audit log', async () => {
  await withAdmin(async (adminId, service) => {
    const view = await service.update(adminId, { flutterwaveSecretKey: KEY, paymentProvider: 'FLUTTERWAVE' });

    const row = await db.platformSetting.findUniqueOrThrow({ where: { key: 'flutterwaveSecretKey' } });
    assert.equal(row.isSecret, true);
    assert.ok(!row.value.includes(KEY), 'never stored in plain text');

    const shown = view.find((setting) => setting.key === 'flutterwaveSecretKey');
    assert.equal(shown?.source, 'admin');
    assert.equal(shown?.value, null);
    assert.equal(shown?.hint, '…7890');
    assert.ok(!JSON.stringify(view).includes(KEY), 'the browser never receives the key');

    assert.equal((await service.resolve()).flutterwaveSecretKey, KEY);
    assert.equal((await service.resolve()).paymentProvider, 'FLUTTERWAVE');

    const logs = await db.auditLog.findMany({ where: { userId: adminId, action: 'platform_setting_changed' } });
    assert.equal(logs.length, 2);
    assert.ok(!JSON.stringify(logs).includes(KEY), 'the audit log never holds the key');
    assert.ok(JSON.stringify(logs).includes('FLUTTERWAVE'), 'ordinary values are logged');

    // Going back to the server value removes the saved one.
    await service.update(adminId, { flutterwaveSecretKey: null });
    assert.equal((await service.resolve()).flutterwaveSecretKey, 'FLWSECK_TEST-from-server-env');
    assert.equal(await db.platformSetting.count({ where: { key: 'flutterwaveSecretKey' } }), 0);
  });
});

test('a saved key that can no longer be decrypted falls back and is flagged', async () => {
  await withAdmin(async (adminId, service) => {
    await db.platformSetting.create({ data: { key: 'flutterwaveSecretKey', value: 'not.a.valid-cipher', isSecret: true, updatedById: adminId } });
    service.clearCache();
    assert.equal((await service.resolve()).flutterwaveSecretKey, 'FLWSECK_TEST-from-server-env');
    const shown = (await service.view()).find((setting) => setting.key === 'flutterwaveSecretKey');
    assert.equal(shown?.unreadable, true);
    assert.equal(shown?.source, 'server');
  });
});

test('reads are cached until the next save or the cache expires', async () => {
  await withAdmin(async (adminId) => {
    let clock = 0;
    const service = new PlatformSettingsService(() => ({ NODE_ENV: 'test' }), () => clock);
    assert.equal((await service.resolve()).paymentProvider, null);

    // A change made elsewhere (another server) is seen once the cache expires.
    await db.platformSetting.create({ data: { key: 'paymentProvider', value: 'PAYSTACK', updatedById: adminId } });
    assert.equal((await service.resolve()).paymentProvider, null, 'still cached');
    clock += 60_000;
    assert.equal((await service.resolve()).paymentProvider, 'PAYSTACK');

    // This server's own save is seen at once.
    await service.update(adminId, { paymentProvider: 'FLUTTERWAVE' });
    assert.equal((await service.resolve()).paymentProvider, 'FLUTTERWAVE');
  });
});
