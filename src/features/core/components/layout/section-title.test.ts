import assert from 'node:assert/strict';
import test from 'node:test';
import { routes } from '@/shared/navigation/routes';
import { sectionTitleFor } from './navItems';

test('workspace pages are titled by their own name, not "All Projects"', () => {
  assert.equal(sectionTitleFor(routes.inbox(), false), 'Inbox');
  assert.equal(sectionTitleFor(routes.goals(), false), 'Goals');
  assert.equal(sectionTitleFor(routes.budgets(), false), 'Budget');
  assert.equal(sectionTitleFor(routes.today(), false), 'Today');
  assert.equal(sectionTitleFor(routes.myTasks(), false), 'My Tasks');
  assert.equal(sectionTitleFor(`${routes.talentDirectory()}/someone`, false), 'Talent Network');
});

test('settings and the projects list keep their titles', () => {
  assert.equal(sectionTitleFor(routes.settings(), false), 'Settings');
  assert.equal(sectionTitleFor(routes.projects(), false), 'All Projects');
});
