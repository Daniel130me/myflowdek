import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createNudgeToken, verifyNudgeToken, NUDGE_TOKEN_TTL_MS } from './action-token';

const SECRET = 'test-secret-for-nudge-tokens';
const NOW = 1_800_000_000_000;
const input = { kind: 'approval' as const, id: 'appr_1', userId: 'user_1' };

describe('nudge action tokens', () => {
  test('round-trips a valid token', () => {
    const token = createNudgeToken(input, { now: NOW, secret: SECRET });
    assert.deepEqual(verifyNudgeToken(token, { now: NOW + 1, secret: SECRET }), { ...input, exp: NOW + NUDGE_TOKEN_TTL_MS });
  });

  test('rejects an expired token', () => {
    const token = createNudgeToken(input, { now: NOW, secret: SECRET });
    assert.equal(verifyNudgeToken(token, { now: NOW + NUDGE_TOKEN_TTL_MS, secret: SECRET }), null);
  });

  test('rejects a token signed with another secret', () => {
    const token = createNudgeToken(input, { now: NOW, secret: 'other' });
    assert.equal(verifyNudgeToken(token, { now: NOW, secret: SECRET }), null);
  });

  test('rejects a tampered payload (someone else\'s user id)', () => {
    const token = createNudgeToken(input, { now: NOW, secret: SECRET });
    const [, signature] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ ...input, userId: 'attacker', exp: NOW + 1000 })).toString('base64url');
    assert.equal(verifyNudgeToken(`${forged}.${signature}`, { now: NOW, secret: SECRET }), null);
  });

  test('rejects malformed input', () => {
    for (const bad of ['', 'abc', 'a.b.c', '.', 'eyJ9.sig']) {
      assert.equal(verifyNudgeToken(bad, { now: NOW, secret: SECRET }), null, bad);
    }
  });

  test('rejects an unknown kind even when correctly signed', () => {
    const token = createNudgeToken({ ...input, kind: 'payment' as never }, { now: NOW, secret: SECRET });
    assert.equal(verifyNudgeToken(token, { now: NOW, secret: SECRET }), null);
  });
});
