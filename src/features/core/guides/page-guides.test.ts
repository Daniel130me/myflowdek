import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_GUIDES, pageGuideKey } from './page-guides';

test('maps URLs to their page guide', () => {
  assert.equal(pageGuideKey('/projects'), 'projects');
  assert.equal(pageGuideKey('/projects/p1'), 'overview');
  assert.equal(pageGuideKey('/projects/p1/board'), 'board');
  assert.equal(pageGuideKey('/projects/p1/settings/custom-fields'), 'custom-fields');
  assert.equal(pageGuideKey('/my-tasks?filter=today'), 'my-tasks');
});

test('pages without a guide show none', () => {
  assert.equal(pageGuideKey('/projects/new'), null);
  assert.equal(pageGuideKey('/projects/p1/tasks/t1'), null);
  assert.equal(pageGuideKey('/unknown'), null);
  assert.equal(pageGuideKey('/'), null);
});

test('every guide has a purpose and two or three steps', () => {
  for (const [key, guide] of Object.entries(PAGE_GUIDES)) {
    assert.ok(guide.purpose.length > 0, key);
    assert.ok(guide.steps.length >= 2 && guide.steps.length <= 3, key);
  }
});
