import assert from 'node:assert/strict';
import test from 'node:test';
import { isUsageArea, USAGE_AREA_LABELS, usageAreaForPath } from './usage-areas';

test('maps app paths to area keys without ids', () => {
  assert.equal(usageAreaForPath('/projects'), 'projects');
  assert.equal(usageAreaForPath('/projects/new'), 'projects');
  assert.equal(usageAreaForPath('/projects/cmx123/board'), 'project-board');
  assert.equal(usageAreaForPath('/projects/cmx123/tasks/t1'), 'project-tasks');
  assert.equal(usageAreaForPath('/my-tasks?view=week'), 'my-tasks');
  assert.equal(usageAreaForPath('/talent'), 'talent');
  assert.equal(usageAreaForPath('/talent/engagements/e1'), 'talent-engagements');
});

test('ignores paths that are not counted areas, including inherited object keys', () => {
  for (const path of ['/', '/admin', '/projects/x/constructor', '/constructor', '/talent/__proto__', '/unknown', null]) {
    assert.equal(usageAreaForPath(path), null, String(path));
  }
  assert.equal(isUsageArea('constructor'), false);
  assert.equal(isUsageArea('project-board'), true);
});

test('every area a path can produce has a label', () => {
  for (const path of ['/projects', '/projects/x/overview', '/today', '/talent/home']) {
    const area = usageAreaForPath(path);
    assert.ok(area && USAGE_AREA_LABELS[area], path);
  }
});
