import test from 'node:test';
import assert from 'node:assert/strict';
import { routeSkeletonKind } from './route-skeleton-kind';

test('portfolio routes use the project list skeleton', () => {
  assert.equal(routeSkeletonKind('/projects'), 'project-list');
  assert.equal(routeSkeletonKind('/projects/'), 'project-list');
  assert.equal(routeSkeletonKind('/projects/new'), 'project-list');
  assert.equal(routeSkeletonKind('/projects?view=grid'), 'project-list');
});

test('a project dashboard uses the overview skeleton', () => {
  assert.equal(routeSkeletonKind('/projects/abc123'), 'project-overview');
  assert.equal(routeSkeletonKind('/projects/abc123/overview'), 'project-overview');
  assert.equal(routeSkeletonKind('/projects/abc123/overview/'), 'project-overview');
});

test('every other page uses the table skeleton', () => {
  assert.equal(routeSkeletonKind('/projects/abc123/board'), 'table');
  assert.equal(routeSkeletonKind('/projects/abc123/tasks/t1'), 'table');
  assert.equal(routeSkeletonKind('/my-tasks'), 'table');
  assert.equal(routeSkeletonKind('/projectsx'), 'table');
  assert.equal(routeSkeletonKind(''), 'table');
  assert.equal(routeSkeletonKind(null), 'table');
  assert.equal(routeSkeletonKind(undefined), 'table');
});
