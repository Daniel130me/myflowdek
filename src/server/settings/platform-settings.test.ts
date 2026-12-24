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
const TOUCHED_KEYS = ['flutterwaveSecretKey', 'flutterwaveWebhookHash', 'paymentProvider', 'googleClientId', 'googleClientSecret'];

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

/* Google sign-in keys: one pair, never mixed across sources. */

const DRIVE_ENV = {
  NODE_ENV: 'test',
  GOOGLE_DRIVE_CLIENT_ID: '111-drive.apps.googleusercontent.com',
  GOOGLE_DRIVE_CLIENT_SECRET: 'drive-client-secret-abcdefghij',
} as const;
const ADMIN_CLIENT_ID = '222-admin.apps.googleusercontent.com';
const ADMIN_CLIENT_SECRET = 'admin-client-secret-abcdefghij';

const googleView = async (service: PlatformSettingsService) => {
  const view = await service.view();
  return {
    id: view.find((setting) => setting.key === 'googleClientId')!,
    secret: view.find((setting) => setting.key === 'googleClientSecret')!,
  };
};

test('with nothing saved, Google sign-in uses the Drive client from the server settings', async () => {
  await withAdmin(async () => {
    const service = new PlatformSettingsService(() => ({ ...DRIVE_ENV }));
    const resolved = await service.resolve();
    assert.equal(resolved.googleClientId, DRIVE_ENV.GOOGLE_DRIVE_CLIENT_ID);
    assert.equal(resolved.googleClientSecret, DRIVE_ENV.GOOGLE_DRIVE_CLIENT_SECRET);

    const { id, secret } = await googleView(service);
    assert.equal(id.source, 'server');
    assert.equal(id.serverVariable, 'GOOGLE_DRIVE_CLIENT_ID');
    assert.equal(secret.serverVariable, 'GOOGLE_DRIVE_CLIENT_SECRET');
    assert.equal(id.pairedWith, 'googleClientSecret');
    assert.equal(secret.hint, '…ghij');
    assert.ok(!JSON.stringify(await service.view()).includes(DRIVE_ENV.GOOGLE_DRIVE_CLIENT_SECRET), 'the secret never reaches the page');
  });
});

test('a dedicated sign-in client on the server wins over the Drive client, but only as a whole pair', async () => {
  await withAdmin(async () => {
    const both = new PlatformSettingsService(() => ({
      ...DRIVE_ENV,
      GOOGLE_CLIENT_ID: '333-signin.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'signin-client-secret-abcdefghij',
    }));
    assert.equal((await both.resolve()).googleClientId, '333-signin.apps.googleusercontent.com');
    assert.equal((await both.resolve()).googleClientSecret, 'signin-client-secret-abcdefghij');

    // Half a dedicated client is ignored rather than mixed with Drive's secret.
    const half = new PlatformSettingsService(() => ({ ...DRIVE_ENV, GOOGLE_CLIENT_ID: '333-signin.apps.googleusercontent.com' }));
    assert.equal((await half.resolve()).googleClientId, DRIVE_ENV.GOOGLE_DRIVE_CLIENT_ID);
    assert.equal((await half.resolve()).googleClientSecret, DRIVE_ENV.GOOGLE_DRIVE_CLIENT_SECRET);

    // Without a full pair anywhere, sign-in has no keys at all.
    const none = new PlatformSettingsService(() => ({ NODE_ENV: 'test', GOOGLE_DRIVE_CLIENT_ID: DRIVE_ENV.GOOGLE_DRIVE_CLIENT_ID }));
    assert.equal((await none.resolve()).googleClientId, null);
    assert.equal((await none.resolve()).googleClientSecret, null);
    assert.equal((await googleView(none)).id.source, 'unset');
  });
});

test('a pair saved on the admin page wins; half a pair is flagged and left unused', async () => {
  await withAdmin(async (adminId) => {
    const service = new PlatformSettingsService(() => ({ ...DRIVE_ENV }));

    await service.update(adminId, { googleClientId: ADMIN_CLIENT_ID });
    let resolved = await service.resolve();
    assert.equal(resolved.googleClientId, DRIVE_ENV.GOOGLE_DRIVE_CLIENT_ID, 'half a saved pair is not used');
    assert.equal(resolved.googleClientSecret, DRIVE_ENV.GOOGLE_DRIVE_CLIENT_SECRET);
    let shown = await googleView(service);
    assert.equal(shown.id.savedButUnused, true);
    assert.equal(shown.id.source, 'server');
    assert.equal(shown.secret.savedButUnused, false);

    await service.update(adminId, { googleClientSecret: ADMIN_CLIENT_SECRET });
    resolved = await service.resolve();
    assert.equal(resolved.googleClientId, ADMIN_CLIENT_ID);
    assert.equal(resolved.googleClientSecret, ADMIN_CLIENT_SECRET);
    shown = await googleView(service);
    assert.equal(shown.id.source, 'admin');
    assert.equal(shown.id.savedButUnused, false);
    assert.equal(shown.secret.serverVariable, null);

    // Removing one half goes back to the Drive client as a whole.
    await service.update(adminId, { googleClientSecret: null });
    assert.equal((await service.resolve()).googleClientSecret, DRIVE_ENV.GOOGLE_DRIVE_CLIENT_SECRET);
    assert.equal((await service.resolve()).googleClientId, DRIVE_ENV.GOOGLE_DRIVE_CLIENT_ID);
  });
});
