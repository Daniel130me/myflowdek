import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  ACCOUNT_FOCUSES,
  DEFAULT_ACCOUNT_FOCUS,
  accountFocusFromQuery,
  isAccountFocus,
  toAccountFocus,
} from './account-focus';
import { homeRouteFor, onboardingRouteFor } from '@/shared/navigation/home-route';
import { routes } from '@/shared/navigation/routes';

test('the client list of account focuses matches the Prisma enum', () => {
  const schema = readFileSync('prisma/schema.prisma', 'utf8');
  const block = schema.match(/enum AccountFocus \{([^}]*)\}/);
  assert.ok(block, 'AccountFocus enum exists in the schema');
  const values = block[1].split('\n').map((line) => line.trim()).filter(Boolean);
  assert.deepEqual(values, [...ACCOUNT_FOCUSES]);
});

test('unknown or missing values fall back to a team account', () => {
  assert.equal(DEFAULT_ACCOUNT_FOCUS, 'TEAM');
  assert.equal(toAccountFocus(undefined), 'TEAM');
  assert.equal(toAccountFocus('ADMIN'), 'TEAM');
  assert.equal(toAccountFocus('FREELANCE'), 'FREELANCE');
  assert.equal(isAccountFocus('freelance'), false, 'focus values are case-sensitive enum values');
});

test('only ?as=freelancer picks the freelancer path at sign-up', () => {
  assert.equal(accountFocusFromQuery('freelancer'), 'FREELANCE');
  assert.equal(accountFocusFromQuery('FREELANCE'), 'TEAM');
  assert.equal(accountFocusFromQuery(null), 'TEAM');
  assert.equal(routes.signupAsFreelancer(), '/login?mode=signup&as=freelancer');
});

test('freelancers and teams have their own setup and home', () => {
  assert.equal(onboardingRouteFor('FREELANCE'), routes.freelancerOnboarding());
  assert.equal(onboardingRouteFor('TEAM'), routes.onboarding());
  assert.equal(homeRouteFor('FREELANCE'), routes.freelancerHome());
  assert.equal(homeRouteFor('TEAM'), routes.projects());
});
