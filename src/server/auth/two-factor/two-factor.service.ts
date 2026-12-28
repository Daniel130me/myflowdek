import { createHash, randomInt } from 'node:crypto';
import QRCode from 'qrcode';
import { z } from 'zod';
import { db } from '@/server/db/client';
import { audit } from '@/server/audit/log';
import { AuthError } from '@/server/auth/authorization';
import { decryptCredential, encryptCredential } from '@/server/storage/crypto';
import { generateTotpSecret, otpauthUri, verifyTotp } from './totp';

/**
 * Two-step sign-in with an authenticator app, plus one-time backup codes.
 *
 * Setup is two calls so a typo can't lock anyone out: start (a secret is
 * saved but not yet required) and enable (only after a correct code from the
 * app). Codes can't be replayed: the last accepted 30-second step is stored
 * and only later steps are accepted, with a conditional write so two
 * requests racing with the same code can't both win.
 */

export const BACKUP_CODE_COUNT = 10;
/** Characters people can't confuse (no 0/O, 1/I/L). */
const BACKUP_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const BACKUP_CODE_HALF_LENGTH = 5;
/** Name shown in the authenticator app. */
export const TWO_FACTOR_ISSUER = 'Swifter Manager';

export const twoFactorCodeSchema = z.object({ code: z.string().trim().min(1, 'Enter the code.').max(32) });

/** "ABCDE-FGHJK" → "ABCDEFGHJK", so dashes, spaces and case don't matter. */
function normalizeBackupCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function hashBackupCode(code: string): string {
  return createHash('sha256').update(normalizeBackupCode(code)).digest('hex');
}

function newBackupCode(): string {
  const pick = () => Array.from({ length: BACKUP_CODE_HALF_LENGTH }, () => BACKUP_CODE_ALPHABET[randomInt(BACKUP_CODE_ALPHABET.length)]).join('');
  return `${pick()}-${pick()}`;
}

/** Replace any backup codes with a fresh set; returns them in clear, once. */
async function replaceBackupCodes(userId: string): Promise<string[]> {
  const codes = Array.from({ length: BACKUP_CODE_COUNT }, newBackupCode);
  await db.$transaction([
    db.twoFactorBackupCode.deleteMany({ where: { userId } }),
    db.twoFactorBackupCode.createMany({ data: codes.map((code) => ({ userId, codeHash: hashBackupCode(code) })) }),
  ]);
  return codes;
}

/** On or off, and how many backup codes are left. */
export async function twoFactorStatus(userId: string) {
  const [user, backupCodesLeft] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { twoFactorEnabledAt: true } }),
    db.twoFactorBackupCode.count({ where: { userId, usedAt: null } }),
  ]);
  return { enabled: user.twoFactorEnabledAt !== null, enabledAt: user.twoFactorEnabledAt, backupCodesLeft };
}

/** Step 1: a new secret and the QR code for the app. Not required until enabled. */
export async function startTwoFactorSetup(userId: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, twoFactorEnabledAt: true } });
  if (user.twoFactorEnabledAt) throw new AuthError('Two-step sign-in is already on.', 409);

  const secret = generateTotpSecret();
  await db.user.update({ where: { id: userId }, data: { twoFactorSecret: encryptCredential(secret), twoFactorLastStep: null } });

  const uri = otpauthUri(secret, user.email, TWO_FACTOR_ISSUER);
  return { secret, otpauthUri: uri, qrSvg: await QRCode.toString(uri, { type: 'svg', margin: 1 }) };
}

/** Step 2: the first correct code turns it on and returns the backup codes. */
export async function enableTwoFactor(userId: string, code: string, now = new Date()) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { twoFactorSecret: true, twoFactorEnabledAt: true } });
  if (user.twoFactorEnabledAt) throw new AuthError('Two-step sign-in is already on.', 409);
  if (!user.twoFactorSecret) throw new AuthError('Start the setup again: there is no code to check against.', 400);

  const step = verifyTotp(decryptCredential(user.twoFactorSecret), code, now, null);
  if (step === null) throw new AuthError("That code didn't work. Check the time on your phone and try the newest code.", 400);

  await db.user.update({ where: { id: userId }, data: { twoFactorEnabledAt: now, twoFactorLastStep: step } });
  const backupCodes = await replaceBackupCodes(userId);
  await audit({ userId, action: 'two_factor_enabled' });
  return { backupCodes };
}

/**
 * Check a second-factor code for someone who has two-step sign-in on: an
 * authenticator code, or else an unused backup code (which is then spent).
 * Returns how it was proved, or null.
 */
export async function verifySecondFactor(userId: string, code: string, now = new Date()): Promise<'app' | 'backup' | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { twoFactorSecret: true, twoFactorEnabledAt: true, twoFactorLastStep: true },
  });
  if (!user?.twoFactorEnabledAt || !user.twoFactorSecret) return null;

  let secret: string | null = null;
  try {
    secret = decryptCredential(user.twoFactorSecret);
  } catch {
    // The credential key changed since setup. App codes can't be checked;
    // backup codes below still work, and the person can set it up again.
    console.error('[two-factor] could not read a saved authenticator secret');
  }
  const step = secret ? verifyTotp(secret, code, now, user.twoFactorLastStep) : null;
  if (step !== null) {
    // Conditional write: of two requests racing with one code, only one wins.
    const claimed = await db.user.updateMany({
      where: { id: userId, OR: [{ twoFactorLastStep: null }, { twoFactorLastStep: { lt: step } }] },
      data: { twoFactorLastStep: step },
    });
    return claimed.count === 1 ? 'app' : null;
  }

  const spent = await db.twoFactorBackupCode.updateMany({
    where: { userId, codeHash: hashBackupCode(code), usedAt: null },
    data: { usedAt: now },
  });
  if (spent.count === 1) {
    await audit({ userId, action: 'two_factor_backup_code_used' });
    return 'backup';
  }
  return null;
}

/** Turn it off. The caller has already confirmed the person (see confirmIdentity). */
export async function disableTwoFactor(userId: string) {
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { twoFactorSecret: null, twoFactorEnabledAt: null, twoFactorLastStep: null } }),
    db.twoFactorBackupCode.deleteMany({ where: { userId } }),
  ]);
  await audit({ userId, action: 'two_factor_disabled' });
}

/** A fresh set of backup codes (old ones stop working). Caller confirms identity first. */
export async function regenerateBackupCodes(userId: string) {
  const { enabled } = await twoFactorStatus(userId);
  if (!enabled) throw new AuthError('Turn on two-step sign-in first.', 400);
  const backupCodes = await replaceBackupCodes(userId);
  await audit({ userId, action: 'two_factor_backup_codes_regenerated' });
  return { backupCodes };
}
