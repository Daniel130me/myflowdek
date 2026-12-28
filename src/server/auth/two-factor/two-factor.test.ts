import assert from 'node:assert/strict';
import test from 'node:test';
import { db } from '@/server/db/client';
import { totpCode, totpStep } from './totp';
import { BACKUP_CODE_COUNT, disableTwoFactor, enableTwoFactor, startTwoFactorSetup, twoFactorStatus, verifySecondFactor } from './two-factor.service';

async function makeUser() {
  return db.user.create({ data: { email: `2fa-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com` } });
}

test('setup, enable, sign-in codes and backup codes', async () => {
  const user = await makeUser();
  const now = new Date('2030-01-01T12:00:00Z');
  try {
    const { secret } = await startTwoFactorSetup(user.id);
    assert.equal((await twoFactorStatus(user.id)).enabled, false, 'not on until a code is confirmed');

    await assert.rejects(enableTwoFactor(user.id, '000000', now), 'a wrong first code does not turn it on');
    const { backupCodes } = await enableTwoFactor(user.id, totpCode(secret, totpStep(now)), now);
    assert.equal(backupCodes.length, BACKUP_CODE_COUNT);
    assert.equal((await twoFactorStatus(user.id)).enabled, true);

    // The code used to turn it on can't be replayed; the next step's code works once.
    const later = new Date(now.getTime() + 30_000);
    assert.equal(await verifySecondFactor(user.id, totpCode(secret, totpStep(now)), later), null);
    const next = totpCode(secret, totpStep(later));
    assert.equal(await verifySecondFactor(user.id, next, later), 'app');
    assert.equal(await verifySecondFactor(user.id, next, later), null, 'same code twice is refused');

    // A backup code works once, in any case and with or without its dash.
    const backup = backupCodes[0];
    assert.equal(await verifySecondFactor(user.id, backup.toLowerCase(), later), 'backup');
    assert.equal(await verifySecondFactor(user.id, backup, later), null);
    assert.equal((await twoFactorStatus(user.id)).backupCodesLeft, BACKUP_CODE_COUNT - 1);

    await disableTwoFactor(user.id);
    const off = await twoFactorStatus(user.id);
    assert.equal(off.enabled, false);
    assert.equal(off.backupCodesLeft, 0);
  } finally {
    await db.user.delete({ where: { id: user.id } });
  }
});
