import assert from 'node:assert/strict';
import test from 'node:test';
import { routes } from '@/shared/navigation/routes';
import { isTalentNotification, notificationDestination } from './destination';

test('a notice link wins over project and task fields', () => {
  assert.equal(
    notificationDestination({ link: '/talent/engagements/abc', projectId: 'p1', taskId: 't1' }),
    '/talent/engagements/abc',
  );
});

test('an unsafe link is ignored, never followed', () => {
  assert.equal(notificationDestination({ link: 'https://evil.example/x' }), null);
  assert.equal(notificationDestination({ link: '//evil.example/x' }), null);
  // With a bad link the notice falls back to its project, as before links existed.
  assert.equal(notificationDestination({ link: 'javascript:alert(1)', projectId: 'p1' }), routes.projectOverview('p1'));
});

test('project and task notices keep their old destinations', () => {
  assert.equal(notificationDestination({ projectId: 'p1', taskId: 't1' }), routes.task('p1', 't1'));
  assert.equal(notificationDestination({ projectId: 'p1' }), routes.projectOverview('p1'));
  assert.equal(notificationDestination({}), null);
});

test('talent notices are recognised by their prefix', () => {
  assert.equal(isTalentNotification('talent_invitation'), true);
  assert.equal(isTalentNotification('task_assigned'), false);
});
