import assert from 'node:assert/strict';
import test from 'node:test';
import { base32Decode, base32Encode, generateTotpSecret, otpauthUri, totpCode, totpStep, verifyTotp } from './totp';

// RFC 6238 appendix B uses the ASCII secret "12345678901234567890" (SHA-1).
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));

test('matches the RFC 6238 test vectors', () => {
  const vectors: Array<[number, string]> = [
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
  ];
  for (const [seconds, expected] of vectors) {
    assert.equal(totpCode(RFC_SECRET, totpStep(new Date(seconds * 1000)), 8), expected, String(seconds));
  }
});

test('base32 round-trips and secrets are 32 characters', () => {
  const bytes = Buffer.from([0, 1, 2, 250, 251, 252, 253, 254, 255]);
  assert.deepEqual(base32Decode(base32Encode(bytes)), bytes);
  assert.match(generateTotpSecret(), /^[A-Z2-7]{32}$/);
});

test('accepts the current code and one step of drift, and refuses reuse', () => {
  const secret = generateTotpSecret();
  const now = new Date('2026-12-28T10:00:15Z');
  const step = totpStep(now);
  assert.equal(verifyTotp(secret, totpCode(secret, step), now, null), step);
  assert.equal(verifyTotp(secret, totpCode(secret, step - 1), now, null), step - 1);
  assert.equal(verifyTotp(secret, totpCode(secret, step + 1), now, null), step + 1);
  assert.equal(verifyTotp(secret, totpCode(secret, step - 2), now, null), null, 'too old');
  assert.equal(verifyTotp(secret, totpCode(secret, step), now, step), null, 'already used');
  assert.equal(verifyTotp(secret, '12345', now, null), null);
  assert.equal(verifyTotp(secret, 'abcdef', now, null), null);
  // Spaces typed by people are fine.
  const code = totpCode(secret, step);
  assert.equal(verifyTotp(secret, `${code.slice(0, 3)} ${code.slice(3)}`, now, null), step);
});

test('builds an otpauth link apps can read', () => {
  const uri = otpauthUri('ABC', 'ada@example.com', 'Swifter Manager');
  assert.ok(uri.startsWith('otpauth://totp/Swifter%20Manager%3Aada%40example.com?'));
  assert.ok(uri.includes('secret=ABC') && uri.includes('issuer=Swifter+Manager') && uri.includes('digits=6'));
});
