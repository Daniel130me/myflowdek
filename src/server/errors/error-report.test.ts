import assert from 'node:assert/strict';
import test from 'node:test';
import { db } from '@/server/db/client';
import { errorFingerprint, MAX_ERROR_ALERTS_PER_HOUR, recordError, scrubErrorText } from './error-report.service';

test('error text loses email addresses and token-like strings', () => {
  const scrubbed = scrubErrorText('No user ada@example.com for token 0123456789abcdef0123456789abcdef01');
  assert.ok(!scrubbed.includes('ada@example.com'));
  assert.ok(!scrubbed.includes('0123456789abcdef0123456789abcdef01'));
});

test('the same bug with different ids and numbers groups together', () => {
  const a = errorFingerprint({ source: 'SERVER', message: 'Task cmx1a2b3c4d5e6f7g8h9i0 not found at row 12' });
  const b = errorFingerprint({ source: 'SERVER', message: 'Task cmz9y8x7w6v5u4t3s2r1q0 not found at row 99' });
  const other = errorFingerprint({ source: 'CLIENT', message: 'Task cmx1a2b3c4d5e6f7g8h9i0 not found at row 12' });
  assert.equal(a, b);
  assert.notEqual(a, other);
});

test('occurrences are counted, query strings dropped, and a fixed error reopens', async () => {
  const message = `Test failure ${Date.now()}-${Math.random()}`;
  try {
    await recordError({ source: 'CLIENT', message, path: '/reset-password?token=abc' });
    await recordError({ source: 'CLIENT', message, path: '/reset-password?token=def' });
    let row = await db.errorReport.findFirstOrThrow({ where: { message } });
    assert.equal(row.occurrences, 2);
    assert.equal(row.path, '/reset-password');
    assert.ok(row.alertedAt, 'the first occurrence alerts');

    await db.errorReport.update({ where: { id: row.id }, data: { resolvedAt: new Date() } });
    await recordError({ source: 'CLIENT', message });
    row = await db.errorReport.findUniqueOrThrow({ where: { id: row.id } });
    assert.equal(row.resolvedAt, null, 'happening again reopens it');
    assert.equal(row.occurrences, 3);
  } finally {
    await db.errorReport.deleteMany({ where: { message } });
  }
});

test('alerts stop at the hourly cap', async () => {
  const prefix = `Cap test ${Date.now()}`;
  try {
    // Fill the cap with rows alerted just now.
    await db.errorReport.createMany({
      data: Array.from({ length: MAX_ERROR_ALERTS_PER_HOUR }, (_, index) => ({
        fingerprint: `${prefix}-${index}`, source: 'SERVER' as const, message: `${prefix} filler ${index}`, alertedAt: new Date(),
      })),
    });
    await recordError({ source: 'SERVER', message: `${prefix} over the cap` });
    const row = await db.errorReport.findFirstOrThrow({ where: { message: `${prefix} over the cap` } });
    assert.equal(row.alertedAt, null);
  } finally {
    await db.errorReport.deleteMany({ where: { message: { startsWith: prefix } } });
  }
});
