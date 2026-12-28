import assert from 'node:assert/strict';
import test from 'node:test';
import { db } from '@/server/db/client';
import { contactMessageSchema, createFeedback, feedbackSchema, isLikelyBot, setSupportMessageStatus } from './support-message.service';

test('the contact form needs a one-line name, a real email and a message', () => {
  assert.equal(contactMessageSchema.safeParse({ name: 'Ada', email: 'ada@example.com', message: 'Hello there' }).success, true);
  assert.equal(contactMessageSchema.safeParse({ name: 'Ada\nBcc: x', email: 'ada@example.com', message: 'Hello there' }).success, false);
  assert.equal(contactMessageSchema.safeParse({ name: 'Ada', email: 'not-an-email', message: 'Hello there' }).success, false);
  assert.equal(contactMessageSchema.safeParse({ name: 'Ada', email: 'ada@example.com', message: 'Hi' }).success, false);
  assert.equal(feedbackSchema.safeParse({ kind: 'CONTACT', message: 'Hello there' }).success, false, 'only feedback kinds in-app');
});

test('a filled honeypot marks a bot', () => {
  assert.equal(isLikelyBot({ website: 'http://spam.example' }), true);
  assert.equal(isLikelyBot({ website: '  ' }), false);
  assert.equal(isLikelyBot({}), false);
});

test('feedback is stored with the page path only, and can be filed and reopened', async () => {
  const user = await db.user.create({ data: { email: `feedback-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`, name: 'Feedback Tester' } });
  try {
    const { id } = await createFeedback({ id: user.id, email: user.email, name: user.name }, {
      kind: 'BUG', message: 'The board will not load', pagePath: '/projects/p1/board?token=secret',
    });
    let row = await db.supportMessage.findUniqueOrThrow({ where: { id } });
    assert.equal(row.pagePath, '/projects/p1/board');
    assert.equal(row.status, 'NEW');

    await setSupportMessageStatus(id, 'RESOLVED');
    row = await db.supportMessage.findUniqueOrThrow({ where: { id } });
    assert.equal(row.status, 'RESOLVED');
    assert.ok(row.resolvedAt);

    await assert.rejects(() => setSupportMessageStatus('no-such-id', 'NEW'), /no longer exists/);
  } finally {
    await db.supportMessage.deleteMany({ where: { userId: user.id } });
    await db.user.delete({ where: { id: user.id } });
  }
});
