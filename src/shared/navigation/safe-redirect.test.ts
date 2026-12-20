import assert from 'node:assert';
import test from 'node:test';
import { toSafeRedirect, withRedirectParam, readRedirectParam } from './safe-redirect';

test('toSafeRedirect keeps in-app paths with query and hash', () => {
  assert.strictEqual(toSafeRedirect('/projects'), '/projects');
  assert.strictEqual(toSafeRedirect('/invitations/abc123'), '/invitations/abc123');
  assert.strictEqual(toSafeRedirect('/projects/p1/tasks?view=board#t1'), '/projects/p1/tasks?view=board#t1');
});

test('toSafeRedirect rejects external and script targets', () => {
  for (const bad of [
    null, undefined, '', 'projects', 'https://evil.com', '//evil.com', '/\\evil.com', '/\\/evil.com',
    '\\\\evil.com', 'javascript:alert(1)', '/\tjavascript:alert(1)', '/\n/evil.com',
  ]) {
    assert.strictEqual(toSafeRedirect(bad as string | null | undefined), null, `expected ${JSON.stringify(bad)} to be rejected`);
  }
});

test('toSafeRedirect rejects loops back into login and API routes', () => {
  assert.strictEqual(toSafeRedirect('/login'), null);
  assert.strictEqual(toSafeRedirect('/login?redirect=/projects'), null);
  assert.strictEqual(toSafeRedirect('/api/auth/session'), null);
  assert.strictEqual(toSafeRedirect('/onboarding'), null);
  // A similarly named page is still allowed.
  assert.strictEqual(toSafeRedirect('/login-help'), '/login-help');
});

test('withRedirectParam encodes the return path', () => {
  assert.strictEqual(withRedirectParam('/login', '/projects/p1/board'), '/login?redirect=%2Fprojects%2Fp1%2Fboard');
  assert.strictEqual(withRedirectParam('/login', '/'), '/login');
  assert.strictEqual(withRedirectParam('/login', '//evil.com'), '/login');
});

test('readRedirectParam validates the query value', () => {
  assert.strictEqual(readRedirectParam('?redirect=%2Finvitations%2Ftok'), '/invitations/tok');
  assert.strictEqual(readRedirectParam('?redirect=https%3A%2F%2Fevil.com'), null);
  assert.strictEqual(readRedirectParam(''), null);
});
