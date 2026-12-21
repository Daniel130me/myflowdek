import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicPage } from './public-pages';

test('marketing, legal and auth pages are public', () => {
  for (const path of [
    '/', '/features', '/pricing/', '/security', '/login', '/login?mode=signup',
    '/forgot-password', '/reset-password', '/verify-email',
    '/legal/terms', '/legal/privacy', '/invitations/abc123',
  ]) {
    assert.equal(isPublicPage(path), true, path);
  }
});

test('app pages, onboarding and look-alike paths are not public', () => {
  for (const path of [
    '/projects', '/projects/p1/board', '/settings', '/onboarding', '/talent',
    '/pricing-admin', '/legalese', '/invitationsx', '/loginx',
  ]) {
    assert.equal(isPublicPage(path), false, path);
  }
  assert.equal(isPublicPage(null), false);
  assert.equal(isPublicPage(''), false);
});
