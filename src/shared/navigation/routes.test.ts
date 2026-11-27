import assert from 'node:assert';
import test from 'node:test';
import { routes, replaceProjectInPath, isProjectSheetPath } from './routes';
import { NAV, BOTTOM_NAV, MORE_NAV, isNavItemActive } from '@/features/flowdeck/components/layout/navItems';

test('routes generator functions produce correct paths', () => {
  assert.strictEqual(routes.projects(), '/projects');
  assert.strictEqual(routes.myTasks(), '/my-tasks');
  assert.strictEqual(routes.talentDirectory(), '/talent');
  assert.strictEqual(routes.talentInvitations(), '/talent/invitations');
  assert.strictEqual(routes.talentProfessional('ada lovelace'), '/talent/professionals/ada%20lovelace');
  assert.strictEqual(routes.talentProfile(), '/talent/profile');
  assert.strictEqual(routes.editTalentProfile(), '/talent/profile/edit');
  assert.strictEqual(routes.projectOverview('p1'), '/projects/p1/overview');
  assert.strictEqual(routes.projectTasks('p1'), '/projects/p1/tasks');
  assert.strictEqual(routes.projectDocuments('p1'), '/projects/p1/documents');
  assert.strictEqual(routes.task('p1', 't101'), '/projects/p1/tasks/t101');
  assert.strictEqual(routes.file('p1', 'f1'), '/projects/p1/files/f1');
});

test('nav items build canonical hrefs from the routes module', () => {
  const byId = (items: typeof NAV, id: string) => items.find(i => i.id === id)!;

  // Workspace-level items ignore the project argument.
  assert.strictEqual(byId(NAV, 'mytasks').href(), '/my-tasks');
  assert.strictEqual(byId(NAV, 'talent').href('p1'), '/talent');

  // Project-scoped items require the open project id.
  assert.strictEqual(byId(NAV, 'dashboard').href('p1'), '/projects/p1/overview');
  assert.strictEqual(byId(NAV, 'board').href('p1'), '/projects/p1/board');
  assert.strictEqual(byId(NAV, 'documents').href('p1'), '/projects/p1/documents');
  // Historic view-id 'deps' keeps its key but resolves to the dependencies URL.
  assert.strictEqual(byId(NAV, 'deps').href('p1'), '/projects/p1/dependencies');

  // Project-scoped items are flagged so the shell can disable them without a project.
  for (const item of NAV) {
    if (item.requiresProject) {
      assert.match(item.href('p1'), /^\/projects\/p1\//, `${item.id} claims to require a project but builds a non-project href`);
    }
  }
});

test('isNavItemActive derives active state from the pathname', () => {
  const byId = (items: typeof NAV, id: string) => items.find(i => i.id === id)!;

  // Prefix matching: detail pages keep their section lit.
  assert.strictEqual(isNavItemActive(byId(NAV, 'tasks'), '/projects/p1/tasks/t9', 'p1'), true);
  assert.strictEqual(isNavItemActive(byId(NAV, 'tasks'), '/projects/p1/tasks', 'p1'), true);
  // ...but a different section does not.
  assert.strictEqual(isNavItemActive(byId(NAV, 'board'), '/projects/p1/tasks', 'p1'), false);

  // Top-level entries match their prefix only.
  assert.strictEqual(isNavItemActive(byId(NAV, 'mytasks'), '/my-tasks'), true);
  assert.strictEqual(isNavItemActive(byId(NAV, 'talent'), '/talent/engagements/e1'), true);

  // "All Projects" (href === /projects) is exact-match: it must not light up
  // while inside a project workspace.
  assert.strictEqual(isNavItemActive({ id: 'projects', label: 'x', icon: byId(NAV, 'mytasks').icon, href: () => '/projects' }, '/projects'), true);
  assert.strictEqual(isNavItemActive({ id: 'projects', label: 'x', icon: byId(NAV, 'mytasks').icon, href: () => '/projects' }, '/projects/p1/tasks', 'p1'), false);
});

test('bottom and overflow nav items all resolve under their required context', () => {
  for (const item of [...BOTTOM_NAV, ...MORE_NAV]) {
    const href = item.href('p1');
    if (item.requiresProject) {
      assert.match(href, /^\/projects\/p1\//);
    } else {
      assert.match(href, /^\//);
    }
  }
});

test('isProjectSheetPath matches only the Sheet section of a project', () => {
  assert.strictEqual(isProjectSheetPath('/projects/p1/sheet'), true);
  assert.strictEqual(isProjectSheetPath('/projects/p1/sheet/'), true);
  assert.strictEqual(isProjectSheetPath('/projects/p1/board'), false);
  assert.strictEqual(isProjectSheetPath('/projects/p1'), false);
  assert.strictEqual(isProjectSheetPath('/sheet'), false);
  assert.strictEqual(isProjectSheetPath('/'), false);
});

test('replaceProjectInPath collapses resource-id tails that would 404 (audit Table 5.1)', () => {
  // A task id belongs to the OLD project — keeping it under the new
  // project's route is a guaranteed 404, so it collapses to the section root.
  assert.strictEqual(replaceProjectInPath('/projects/p1/tasks/t1', 'p2'), '/projects/p2/tasks');
  assert.strictEqual(replaceProjectInPath('/projects/p1/tasks/t1/duplicate', 'p2'), '/projects/p2/tasks');
  assert.strictEqual(replaceProjectInPath('/projects/p1/files/f1', 'p2'), '/projects/p2/files');
  // The new-task overlay is not a stored resource — safe to keep.
  assert.strictEqual(replaceProjectInPath('/projects/p1/tasks/new', 'p2'), '/projects/p2/tasks/new');
});

test('replaceProjectInPath keeps context where it is safe', () => {
  assert.strictEqual(replaceProjectInPath('/projects/p1/board', 'p2'), '/projects/p2/board');
  assert.strictEqual(replaceProjectInPath('/projects/p1/settings/custom-fields', 'p2'), '/projects/p2/settings/custom-fields');
  assert.strictEqual(replaceProjectInPath('/projects/p1', 'p2'), '/projects/p2/overview');
  assert.strictEqual(replaceProjectInPath('/my-tasks', 'p2'), '/projects/p2/overview');
});
