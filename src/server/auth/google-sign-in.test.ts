import assert from 'node:assert/strict';
import test from 'node:test';
import { db } from '@/server/db/client';
import { updatePlatformSettingsSchema } from '@/server/settings/platform-settings';
import { GOOGLE_SIGN_IN_FALLBACK_ERROR, googleSignInErrorMessage } from '@/shared/auth/google-sign-in';
import { resolveGoogleSignIn } from './google-sign-in';

/*
 * Who a Google sign-in belongs to, against the test database: new accounts,
 * returning ones, linking to an existing email account without letting a
 * stranger's earlier password survive, and the refusals.
 */

const run = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function cleanup(emails: string[]) {
  await db.user.deleteMany({ where: { email: { in: emails } } });
}

test('a new Google sign-up creates a verified account with the chosen focus and no password', async () => {
  const id = run();
  const email = `google-new-${id}@example.com`;
  try {
    const first = await resolveGoogleSignIn({ sub: `sub-${id}`, email, email_verified: true, name: 'Ada Obi' }, 'FREELANCE');
    assert.ok(first.ok && first.created);
    const row = await db.user.findUniqueOrThrow({ where: { email } });
    assert.equal(row.googleSubject, `sub-${id}`);
    assert.ok(row.emailVerifiedAt);
    assert.equal(row.passwordHash, null);
    assert.equal(row.accountFocus, 'FREELANCE');
    assert.equal(row.name, 'Ada Obi');

    // Coming back signs in to the same account, whatever the cookie says now.
    const again = await resolveGoogleSignIn({ sub: `sub-${id}`, email, email_verified: true }, 'TEAM');
    assert.ok(again.ok && !again.created);
    assert.equal(again.ok && again.account.id, row.id);
    assert.equal((await db.user.findUniqueOrThrow({ where: { email } })).accountFocus, 'FREELANCE');

    // Matched on Google's id even after the Gmail address changes.
    const renamed = await resolveGoogleSignIn({ sub: `sub-${id}`, email: `renamed-${id}@example.com`, email_verified: true }, null);
    assert.equal(renamed.ok && renamed.account.id, row.id);
  } finally {
    await cleanup([email]);
  }
});

test('an unverified Google email is refused and creates nothing', async () => {
  const id = run();
  const email = `google-unverified-${id}@example.com`;
  const result = await resolveGoogleSignIn({ sub: `sub-${id}`, email, email_verified: false }, 'TEAM');
  assert.deepEqual(result, { ok: false, reason: 'google_email_unverified' });
  assert.equal(await db.user.count({ where: { email } }), 0);
});

test('linking to a verified email account keeps its password', async () => {
  const id = run();
  const email = `google-verified-${id}@example.com`;
  try {
    const existing = await db.user.create({ data: { email, passwordHash: 'hash', emailVerifiedAt: new Date(), onboardedAt: new Date() } });
    const result = await resolveGoogleSignIn({ sub: `sub-${id}`, email: email.toUpperCase(), email_verified: true }, 'FREELANCE');
    assert.ok(result.ok && result.linked);
    assert.equal(result.ok && result.account.id, existing.id);
    const row = await db.user.findUniqueOrThrow({ where: { id: existing.id } });
    assert.equal(row.passwordHash, 'hash');
    assert.equal(row.googleSubject, `sub-${id}`);
    assert.equal(row.accountFocus, 'TEAM', 'an existing account keeps its focus');
  } finally {
    await cleanup([email]);
  }
});

test('linking to an unverified email account removes its password and signs out its sessions', async () => {
  const id = run();
  const email = `google-preclaimed-${id}@example.com`;
  try {
    // Someone registered this address with a password but never proved they own the inbox.
    const existing = await db.user.create({ data: { email, passwordHash: 'set-by-someone', sessionVersion: 3 } });
    const result = await resolveGoogleSignIn({ sub: `sub-${id}`, email, email_verified: true }, null);
    assert.ok(result.ok && result.linked);
    const row = await db.user.findUniqueOrThrow({ where: { id: existing.id } });
    assert.equal(row.passwordHash, null);
    assert.equal(row.sessionVersion, 4);
    assert.ok(row.emailVerifiedAt);
    assert.equal(result.ok && result.account.sessionVersion, 4, 'the new session carries the new version');
  } finally {
    await cleanup([email]);
  }
});

test('an email linked to another Google account, or a turned-off account, is refused', async () => {
  const id = run();
  const linkedEmail = `google-linked-${id}@example.com`;
  const offEmail = `google-off-${id}@example.com`;
  try {
    await db.user.create({ data: { email: linkedEmail, googleSubject: `other-${id}`, emailVerifiedAt: new Date() } });
    assert.deepEqual(
      await resolveGoogleSignIn({ sub: `sub-${id}`, email: linkedEmail, email_verified: true }, null),
      { ok: false, reason: 'google_account_conflict' },
    );

    await db.user.create({ data: { email: offEmail, status: 'DISABLED' } });
    assert.deepEqual(
      await resolveGoogleSignIn({ sub: `off-${id}`, email: offEmail, email_verified: true }, null),
      { ok: false, reason: 'account_inactive' },
    );
    const off = await db.user.findUniqueOrThrow({ where: { email: offEmail } });
    assert.equal(off.googleSubject, null, 'a turned-off account is not linked');
  } finally {
    await cleanup([linkedEmail, offEmail]);
  }
});

test('Google sign-in messages and client settings', () => {
  assert.match(googleSignInErrorMessage('google_email_unverified') ?? '', /isn't verified/);
  assert.equal(googleSignInErrorMessage('OAuthCallback'), GOOGLE_SIGN_IN_FALLBACK_ERROR);
  assert.equal(googleSignInErrorMessage('CredentialsSignin'), null, 'email sign-in errors are handled by the form');
  assert.equal(googleSignInErrorMessage(null), null);

  const ok = (input: unknown) => updatePlatformSettingsSchema.safeParse(input).success;
  assert.equal(ok({ googleClientId: '1234567890-abc123def456.apps.googleusercontent.com' }), true);
  assert.equal(ok({ googleClientId: 'not-a-client-id' }), false);
  assert.equal(ok({ googleClientSecret: 'short' }), false);
  assert.equal(ok({ googleClientSecret: 'GOCSPX-abcdefghijklmnopqrstuvwx' }), true);
});
