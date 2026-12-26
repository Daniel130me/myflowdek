import assert from 'node:assert';
import { test } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { migrateState } from '../../data/local-storage/storageAdapter';
import { routes, replaceProjectInPath } from '../../shared/navigation/routes';
import { NAV, isNavItemActive } from './components/layout/navItems';

// 1. Legacy task migration enforces collection projectId
test('Legacy task migration enforces collection projectId', () => {
  const sample = {
    tasksByProject: {
      p2: [{ id: 't1', projectId: 'p1', name: 'Task 1' }],
    },
  };
  const migrated = migrateState(sample);
  assert.strictEqual(migrated.tasksByProject?.p2[0].projectId, 'p2');
});

// 2. Navigation logic — view-id mapping is gone; nav items carry typed hrefs
test('dashboard nav item without a project falls back to /projects', () => {
  const dashboard = NAV.find(n => n.id === 'dashboard')!;
  assert.strictEqual(dashboard.href(undefined), '/projects');
});

test('routes.task generates correct path with pId and taskId', () => {
  assert.strictEqual(routes.task('p-alpha', 't-omega'), '/projects/p-alpha/tasks/t-omega');
});

test('project switching keeps safe subroutes and collapses foreign resource ids', () => {
  // Safe section tails survive the switch…
  assert.strictEqual(replaceProjectInPath('/projects/old-project/board', 'new-project'), '/projects/new-project/board');
  // …but a resource-id tail points at the OLD project's task under the NEW
  // project's route — a guaranteed 404 (audit Table 5.1) — so it collapses
  // to the section root.
  assert.strictEqual(replaceProjectInPath('/projects/old-project/tasks/task-1', 'new-project'), '/projects/new-project/tasks');
  // The bare project root resolves explicitly to the overview.
  assert.strictEqual(replaceProjectInPath('/projects/old-project', 'new-project'), '/projects/new-project/overview');
});

test('new task entry points use the canonical intercepted task workspace', () => {
  const layout = readFileSync(join(process.cwd(), 'src/app/(product)/layout.tsx'), 'utf8');
  const commandPalette = readFileSync(join(process.cwd(), 'src/app/(product)/@modal/(.)command/page.tsx'), 'utf8');
  const newTaskHandlers = layout
    .split('onShowNewTask')
    .slice(1)
    .map((section) => section.slice(0, section.indexOf('onSearchFocus') >= 0 ? section.indexOf('onSearchFocus') : 450));

  assert.ok(newTaskHandlers.length >= 2, 'keyboard and top-bar handlers should both be present');
  assert.ok(newTaskHandlers.every((handler) => handler.includes('routes.newTask(createProjectId)')));
  assert.ok(!layout.includes('<NewTaskModal'));
  assert.ok(layout.includes('if (!state.showNewTask) return;'));
  assert.ok(commandPalette.includes('router.replace(routes.newTask(pid))'));
  const intercepted = readFileSync(join(process.cwd(), 'src/app/(product)/@modal/(.)projects/[projectId]/tasks/new/page.tsx'), 'utf8');
  // The route opens the quick form first; the full form stays one click away.
  assert.ok(intercepted.includes('<NewTaskFlow'));
  const flow = readFileSync(join(process.cwd(), 'src/features/core/components/modals/NewTaskFlow.tsx'), 'utf8');
  assert.ok(flow.includes('<NewTaskModal') && flow.includes('<QuickTaskModal'));

  const modal = readFileSync(join(process.cwd(), 'src/features/core/components/modals/NewTaskModal.tsx'), 'utf8');
  assert.ok(modal.includes('Cancel'));
});

test('project overview waits for the first project request before notFound', () => {
  const hook = readFileSync(join(process.cwd(), 'src/features/core/hooks/useProject.ts'), 'utf8');

  assert.ok(hook.includes('useState(Boolean(projectId))'));
  assert.ok(hook.includes('requestedProjectId !== projectId'));
  assert.ok(hook.includes('setLoading(true)'));
});

test('project overview page does not re-fetch the project already loaded by the layout', () => {
  const overview = readFileSync(join(process.cwd(), 'src/app/(product)/projects/[projectId]/overview/page.tsx'), 'utf8');

  assert.ok(!overview.includes('useProject(projectId)'));
  assert.ok(overview.includes('state.projects[projectId]'));
});

test('projects portfolio page reads the workspace list from the hook instead of the global store', () => {
  const page = readFileSync(join(process.cwd(), 'src/app/(product)/projects/(portfolio)/page.tsx'), 'utf8');

  assert.ok(page.includes('projects: workspaceProjects'));
  assert.ok(!page.includes('const projects = state.projects'));
});

test('post-login navigation keeps one loading placeholder per page', () => {
  const app = (path: string) => join(process.cwd(), 'src/app/(product)', path);
  const loginPage = readFileSync(join(process.cwd(), 'src/app/(auth)/login/page.tsx'), 'utf8');
  const productLayout = readFileSync(app('layout.tsx'), 'utf8');
  const portfolioLoading = readFileSync(app('projects/(portfolio)/loading.tsx'), 'utf8');
  const projectLoading = readFileSync(app('projects/[projectId]/loading.tsx'), 'utf8');
  const projectLayout = readFileSync(app('projects/[projectId]/layout.tsx'), 'utf8');

  // Signed-in routing is a client-side replace (no full reload that would
  // replay every loading boundary); it now picks the home by account focus.
  assert.ok(loginPage.includes('router.replace(homeRouteFor(auth.accountFocus))'));
  assert.ok(!loginPage.includes('window.location.href'));
  assert.ok(!existsSync(app('loading.tsx')), 'product routes must not share an overview-specific fallback');
  // A loading.tsx directly under /projects would wrap every project page in the
  // portfolio-list skeleton, which then swaps to a different skeleton.
  assert.ok(!existsSync(app('projects/loading.tsx')), 'the portfolio skeleton must not wrap project pages');
  assert.ok(portfolioLoading.includes('<ProjectListSkeleton />'));
  assert.ok(projectLoading.includes('<RouteSkeleton />'));
  assert.ok(projectLayout.includes('<RouteSkeleton />'));
  assert.ok(productLayout.includes('skeletonForPath(pathname)'));
});

test('task detail route keeps loading until the task fetch resolves and stays above the bottom nav', () => {
  const page = readFileSync(join(process.cwd(), 'src/app/(product)/projects/[projectId]/tasks/[taskId]/page.tsx'), 'utf8');
  const panel = readFileSync(join(process.cwd(), 'src/features/core/components/modals/TaskDetailPanel.tsx'), 'utf8');
  const hook = readFileSync(join(process.cwd(), 'src/features/core/hooks/useTasks.ts'), 'utf8');

  assert.ok(page.includes('tasksLoading'));
  assert.ok(page.includes('<TaskDetailSkeleton />'));
  assert.ok(page.includes('cachedTask ?? fetchedTasks.find'));
  assert.ok(page.includes('!tasksLoading && !tasksError'));
  assert.ok(hook.includes('useState(Boolean(projectId))'));
  assert.ok(hook.includes('requestedProjectId !== projectId'));
  // H-23: the panel renders through the Radix-backed Modal primitive, which
  // carries the z-index that keeps it above the bottom nav.
  const workspace = readFileSync(join(process.cwd(), 'src/features/core/components/modals/TaskWorkspace.tsx'), 'utf8');
  assert.ok(panel.includes('<TaskWorkspace'));
  assert.ok(workspace.includes('zIndex={70}'));
  assert.ok(workspace.includes('variant="full"'));
});

test('intercepted task route waits for hydration instead of falling through to a full-page 404', () => {
  const modalRoute = readFileSync(join(process.cwd(), 'src/app/(product)/@modal/(.)projects/[projectId]/tasks/[taskId]/page.tsx'), 'utf8');

  assert.ok(modalRoute.includes('useProjectTasks(cachedTask ? null : projectId)'));
  assert.ok(modalRoute.includes('cachedTask ?? fetchedTasks.find'));
  assert.ok(modalRoute.includes('!task && !tasksLoading && !tasksError'));
  assert.ok(modalRoute.includes('<TaskDetailSkeleton />'));
  assert.ok(modalRoute.indexOf('if (!task && !tasksLoading && !tasksError)') < modalRoute.indexOf('notFound();'));
});

test('mobile task cards open when clicking anywhere on the card', () => {
  const taskList = readFileSync(join(process.cwd(), 'src/features/core/components/views/TaskListView.tsx'), 'utf8');

  assert.ok(taskList.includes('role="button"'));
  assert.ok(taskList.includes('onClick={() => onOpenTask(t.id)}'));
  assert.ok(taskList.includes("e.key === 'Enter' || e.key === ' '"));
});

// 3. New task navigation does not guess a project
test('New task navigation without project ID defaults to projects page', () => {
  // Simulating the logic in CommandPalette onNewTask
  const handleNewTask = (projectId?: string) => {
    if (projectId) return routes.newTask(projectId);
    return routes.projects();
  };
  
  assert.strictEqual(handleNewTask(), '/projects');
  assert.strictEqual(handleNewTask('p123'), '/projects/p123/tasks/new');
});

// 4. Verification of routes for views with project IDs
test('project-scoped nav items generate project routes from the typed hrefs', () => {
  const byId = (id: string) => NAV.find(n => n.id === id)!;
  assert.strictEqual(byId('board').href('p1'), '/projects/p1/board');
  assert.strictEqual(byId('tasks').href('p1'), '/projects/p1/tasks');
  assert.strictEqual(byId('sheet').href('p1'), '/projects/p1/sheet');
  // Active-state derivation from the pathname (replaces view-id equality).
  assert.strictEqual(isNavItemActive(byId('board'), '/projects/p1/board/t9', 'p1'), true);
  assert.strictEqual(isNavItemActive(byId('board'), '/projects/p1/tasks', 'p1'), false);
});

test('timeline refresh waits for project-store hydration and fetches its tasks', () => {
  const layout = readFileSync(join(process.cwd(), 'src/app/(product)/projects/[projectId]/layout.tsx'), 'utf8');
  const timeline = readFileSync(join(process.cwd(), 'src/app/(product)/projects/[projectId]/timeline/page.tsx'), 'utf8');

  assert.ok(layout.includes('!projectExistsInStore && (loading || project)'));
  assert.ok(timeline.includes('useProjectTasks(projectId)'));
});

test('project files can be linked to several tasks through the authenticated endpoint', () => {
  const schema = readFileSync(join(process.cwd(), 'prisma/schema.prisma'), 'utf8');
  const store = readFileSync(join(process.cwd(), 'src/features/core/store/useAppStore.ts'), 'utf8');
  const fileRoute = readFileSync(join(process.cwd(), 'src/app/api/files/[fileId]/route.ts'), 'utf8');
  const fileService = readFileSync(join(process.cwd(), 'src/server/files/file.service.ts'), 'utf8');
  const taskPanel = readFileSync(join(process.cwd(), 'src/features/core/components/modals/TaskDetailPanel.tsx'), 'utf8');

  assert.ok(schema.includes('model TaskFile'));
  assert.ok(fileService.includes('db.taskFile.upsert'));
  assert.ok(fileService.includes('await db.$transaction(['));
  assert.ok(!fileService.includes('db.$transaction(async'));
  assert.ok(store.includes('apiLinkFile(id, taskId, linked)'));
  assert.ok(store.includes("toast.error('Failed to update task attachment'"));
  assert.ok(fileRoute.includes('export async function PATCH'));
  assert.ok(fileRoute.includes("requireProjectCapability(user.id, file.projectId, 'EDIT_TASK')"));
  assert.ok(taskPanel.includes('Also used by'));
  assert.ok(!taskPanel.includes("'In use'"));
});

test('comments can persist project file references and expose accessible controls', () => {
  const schema = readFileSync(join(process.cwd(), 'prisma/schema.prisma'), 'utf8');
  const service = readFileSync(join(process.cwd(), 'src/server/comments/comment.service.ts'), 'utf8');
  const commentsUi = readFileSync(join(process.cwd(), 'src/features/core/components/ui/CommentsSection.tsx'), 'utf8');

  assert.ok(schema.includes('model CommentAttachment'));
  assert.ok(service.includes('id: { in: fileIds }'));
  assert.ok(service.includes("throw new AuthError('One or more attached files are not available in this project'"));
  assert.ok(commentsUi.includes('aria-label="Attach files"'));
  // Files can be uploaded from the device straight into a comment.
  assert.ok(commentsUi.includes('<DeviceFilePicker onSelect={uploadAndAttach}'));
  assert.ok(commentsUi.includes('aria-label="Send comment"'));
  /* 44px touch targets — converted from inline style to utility classes. */
  assert.ok(commentsUi.includes('h-11 w-11'), 'attach/send controls must keep their 44px touch targets');
  assert.ok(commentsUi.includes('<MarkdownToolbar'));
  assert.ok(commentsUi.includes('mentionedUserIds'));
});

test('both task detail routes load the real activity feed', () => {
  const fullRoute = readFileSync(join(process.cwd(), 'src/app/(product)/projects/[projectId]/tasks/[taskId]/page.tsx'), 'utf8');
  const modalRoute = readFileSync(join(process.cwd(), 'src/app/(product)/@modal/(.)projects/[projectId]/tasks/[taskId]/page.tsx'), 'utf8');

  assert.ok(fullRoute.includes('useTaskActivity(taskId || null)'));
  assert.ok(modalRoute.includes('useTaskActivity(taskId || null)'));
  assert.ok(!modalRoute.includes('state.activityByProject'));
});

test('task creation and task details share a full screen workspace', () => {
  const root = 'src/features/core/components/modals';
  const create = readFileSync(join(process.cwd(),root,'NewTaskModal.tsx'),'utf8');
  const detail = readFileSync(join(process.cwd(),root,'TaskDetailPanel.tsx'),'utf8');
  const workspace = readFileSync(join(process.cwd(),root,'TaskWorkspace.tsx'),'utf8');
  for (const source of [create,detail]) {
    assert.ok(source.includes('<TaskWorkspace'));
    assert.ok(source.includes('title="Properties"'));
    assert.ok(source.includes('title="Schedule"'));
    assert.ok(source.includes('label="Task name"'));
    assert.ok(source.includes('label="Start date"'));
    assert.ok(!source.includes('variant="right-panel"'));
  }
  assert.ok(workspace.includes('variant="full"'));
  assert.ok(workspace.includes('shrink-0'));
  assert.ok(create.includes('await onCreate('));
});

test('dark theme uses contrasting primary labels and readable muted text', () => {
  const css = readFileSync(join(process.cwd(),'src/app/globals.css'),'utf8');
  const dark = css.slice(css.indexOf('\n.dark {'),css.indexOf('\n* {',css.indexOf('\n.dark {')));
  const vars = new Map([...dark.matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})/g)].map(m=>[m[1],m[2]]));
  const luminance = (hex: string) => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4).reduce((sum,c,i)=>sum+c*[0.2126,0.7152,0.0722][i],0);
  for(const [foreground,background] of [['--primary-foreground','--primary'],['--muted-foreground','--card'],['--ink-faint','--card'],['--sidebar-dim','--sidebar'],['--teal','--card'],['--purple','--card'],['--red','--card']]) {
    const a=vars.get(foreground), b=vars.get(background);
    assert.ok(a && b);
    const l1=luminance(a),l2=luminance(b);
    assert.ok((Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05)>=4.5,foreground+' on '+background);
  }
});

test('Timeline toolbar labels remain readable when disabled and tasks are selectable in mobile groups', () => {
  const base = 'src/features/core/components';
  const mobile = readFileSync(join(process.cwd(),base,'toolbar/MobileToolbarSheet.tsx'),'utf8');
  const grid = readFileSync(join(process.cwd(),base,'toolbar/GridToolbar.tsx'),'utf8');
  const timeline = readFileSync(join(process.cwd(),base,'views/TimelineView.tsx'),'utf8');
  assert.ok(mobile.includes("disabled ? 'cursor-not-allowed text-muted-foreground'"));
  assert.ok(!mobile.includes('text-border opacity-40'));
  assert.ok(!grid.includes('text-muted-foreground opacity-50'));
  assert.ok(timeline.includes('function mobileSelection'));
  assert.equal((timeline.match(/\{mobileSelection\((?:child|t)\)\}/g) || []).length,4);
  assert.ok(!timeline.includes("t.progress > 45 ? 'text-white'"));
  assert.ok(timeline.includes('stroke="var(--muted-foreground)"'));
});

test('board swimlanes retain untagged tasks and support keyboard collision detection', () => {
  const board = readFileSync(join(process.cwd(),'src/features/core/components/views/BoardView.tsx'),'utf8');
  assert.ok(board.includes("label = 'No tags'"));
  assert.ok(board.includes('rectIntersection(args)'));
  assert.ok(board.includes('function DroppableColumn'));
  assert.ok(!board.includes('function ColumnCard('));
});
test('sheet clears nullable fields and selects by visible row identity', () => {
  const sheet = readFileSync(join(process.cwd(),'src/features/core/components/views/SheetView.tsx'),'utf8');
  assert.ok(sheet.includes('dueDate: e.target.value'));
  assert.ok(!sheet.includes('dueDate: e.target.value || undefined'));
  assert.ok(sheet.includes('filtered.every(t => grid.selectedIds.has(t.id))'));
  assert.ok(sheet.includes('<option value="">Unassigned</option>'));
});
test('task list manual reorder uses global row identity and theme-aware hover', () => {
  const list = readFileSync(join(process.cwd(),'src/features/core/components/views/TaskListView.tsx'),'utf8');
  assert.ok(list.includes("useState('manual')"));
  assert.ok(list.includes('sorted.findIndex(row => row.id === t.id)'));
  assert.ok(list.includes('background: var(--muted)'));
});

test('mobile sheet offers all editable fields without frozen columns obscuring content', () => {
  const sheet = readFileSync(join(process.cwd(),'src/features/core/components/views/SheetView.tsx'),'utf8');
  assert.ok(sheet.includes("useState<'cards' | 'table'>('cards')"));
  assert.ok(sheet.includes('visibleCols.map(c=>'));
  assert.ok(sheet.includes('Open task details'));
  assert.ok(sheet.includes('md:sticky md:left-[136px]'));
});
test('mobile task actions retain visible navigation and safe-area spacing', () => {
  const base = 'src/features/core/components';
  const nav = readFileSync(join(process.cwd(),base,'layout/BottomNav.tsx'),'utf8');
  const more = readFileSync(join(process.cwd(),base,'layout/MoreMenu.tsx'),'utf8');
  const bar = readFileSync(join(process.cwd(),base,'ui/BulkActionBar.tsx'),'utf8');
  const tools = readFileSync(join(process.cwd(),base,'toolbar/MobileToolbarSheet.tsx'),'utf8');
  assert.ok(nav.includes('grid-cols-5'));
  assert.ok(nav.includes('h-[calc(64px+env(safe-area-inset-bottom,0px))]'));
  assert.ok(more.includes('max-h-[85dvh]'));
  assert.ok(bar.includes('label="Selected task actions"'));
  assert.ok(!bar.includes('bg-secondary text-white'));
  assert.ok(tools.includes('ConfirmDeleteDialog'));
  assert.ok(tools.includes('Manage custom columns'));
  assert.ok(tools.includes('recurrencePicker'));
});
