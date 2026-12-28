import assert from 'node:assert/strict';
import test from 'node:test';
import { db } from '@/server/db/client';
import { readUnsubscribeToken, setEmailPreference, unsubscribeToken, withUnsubscribe } from './email-preferences';

test('an unsubscribe token names one person and one kind of email', () => {
  const token = unsubscribeToken('user-1', 'talent');
  assert.deepEqual(readUnsubscribeToken(token), { userId: 'user-1', category: 'talent' });
});

test('an altered unsubscribe token is refused', () => {
  const [userId, , signature] = unsubscribeToken('user-1', 'talent').split('.');
  // Same signature, other kind of email or other person.
  assert.equal(readUnsubscribeToken(`${userId}.approvals.${signature}`), null);
  assert.equal(readUnsubscribeToken(`user-2.talent.${signature}`), null);
  assert.equal(readUnsubscribeToken(`${userId}.talent.${signature}x`), null);
  assert.equal(readUnsubscribeToken(`${userId}.constructor.${signature}`), null);
  assert.equal(readUnsubscribeToken(''), null);
  assert.equal(readUnsubscribeToken('a.b.c.d'), null);
});

test('optional emails carry a footer link and one-click headers', () => {
  const email = withUnsubscribe({ to: 'a@example.com', subject: 'Hi', text: 'Body', html: '<p>Body</p>' }, 'user-1', 'approvals');
  assert.match(email.text, /\/unsubscribe\?token=/);
  assert.match(email.html ?? '', /Unsubscribe<\/a>/);
  assert.match(email.headers?.['List-Unsubscribe'] ?? '', /^<.+\/api\/email\/unsubscribe\?token=.+>$/);
  assert.equal(email.headers?.['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
});

test('a preference turns off only its own kind of email', async () => {
  const user = await db.user.create({ data: { email: `prefs-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com` } });
  try {
    await setEmailPreference(user.id, 'talent', false, 'unsubscribe_link');
    const after = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { emailTalentUpdates: true, emailApprovalReminders: true, checkInsEnabled: true } });
    assert.equal(after.emailTalentUpdates, false);
    assert.equal(after.emailApprovalReminders, true);
    assert.equal(after.checkInsEnabled, true);
  } finally {
    await db.user.delete({ where: { id: user.id } });
  }
});
