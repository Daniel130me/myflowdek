import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { isTalentNetworkEnabled } from './feature-flags';
import { moderateProfileSchema } from './moderation.schemas';

test('Talent Network flag defaults on but honors an explicit false value', () => {
  assert.equal(isTalentNetworkEnabled(undefined), true);
  assert.equal(isTalentNetworkEnabled('true'), true);
  assert.equal(isTalentNetworkEnabled(' FALSE '), false);
});

test('API mutation proxy covers Talent and task-integrated endpoints', () => {
  const proxySource = readFileSync('src/proxy.ts', 'utf8');

  // The shared API matcher covers /api/talent and task-integrated API routes;
  // UI pages are not part of this API mutation-rate-limiting proxy.
  assert.ok(proxySource.includes("matcher: '/api/:path*'"));
  assert.ok(proxySource.includes("const MUTATION_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE'])"));
  assert.ok(proxySource.includes("const CRON_PREFIX = '/api/cron'"));
  assert.ok(proxySource.includes('pathname.startsWith(CRON_PREFIX)'));
});;

test('moderation exposes only implemented profile state transitions', () => {
  assert.equal(moderateProfileSchema.safeParse({ profileId: 'profile-1', action: 'SUSPEND', reason: 'Policy violation' }).success, true);
  assert.equal(moderateProfileSchema.safeParse({ profileId: 'profile-1', action: 'DELETE', reason: 'Policy violation' }).success, false);
});

test('Talent API routes use the centralized account-status session check', () => {
  const apiRoot = 'src/app/api/talent';
  const routeFiles = readdirSync(apiRoot, { recursive: true, encoding: 'utf8' })
    .filter((entry) => entry.endsWith('route.ts'));

  for (const routeFile of routeFiles) {
    const source = readFileSync(path.join(apiRoot, routeFile), 'utf8');
    assert.doesNotMatch(source, /getServerSession/, `${routeFile} bypasses requireAuthenticatedUser`);
  }
});
