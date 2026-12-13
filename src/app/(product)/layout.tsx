'use client';

import React, { useEffect, useRef } from 'react';
import { usePathname, useRouter, useParams } from 'next/navigation';
import { type TaskPriority } from '@/features/flowdeck/model';
import { useViewport } from '@/features/flowdeck/hooks/useViewport';
import { useWorkspaces } from '@/features/flowdeck/hooks/useWorkspaces';
import { useKeyboardShortcuts } from '@/features/flowdeck/hooks/useKeyboardShortcuts';
import { FlowdekDataProvider } from '@/providers/FlowdekDataProvider';
import { WorkspaceProvider } from '@/providers/WorkspaceProvider';
import { MemberDirectoryProvider, useProjectMembers, ConfirmProvider } from '@/features/flowdeck/components/ui';
import { useAuth } from '@/features/flowdeck/components/auth';
import { useMyTasksBadge } from '@/features/flowdeck/hooks/useMyTasksBadge';
import {
  Sidebar, MobileSidebar, TopBar, MobileSearchRow, BottomNav, MoreMenu,
} from '@/features/flowdeck/components/layout';
import { BulkActionBar } from '@/features/flowdeck/components/ui';
import { PageExample } from '@/features/flowdeck/components/ui/PageExample';
import { NewTaskModal } from '@/features/flowdeck/components/modals';
import { useFlowDeck } from '@/features/flowdeck/store/useFlowDeck';
import { routes, replaceProjectInPath, isProjectSheetPath } from '@/shared/navigation/routes';
import { getSingleParam } from '@/shared/utils/routeParams';
import type { TopBarHandle } from '@/features/flowdeck/components/layout/TopBar';
import { Toaster } from '@/components/ui/sonner';
import { ProjectListSkeleton, ProductShellSkeleton } from '@/components/ui/skeleton';

/**
 * Authenticated product shell.
 *
 * Theme (light/dark) is owned by next-themes at the root layout — the `.dark`
 * class on <html> drives every token via Tailwind's dark: variants, so this
 * shell carries no theme state at all.
 */
export default function ProductLayout({ children, modal }: { children: React.ReactNode; modal?: React.ReactNode }) {
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (auth.ready) {
      if (!auth.isAuthenticated) {
        router.replace(routes.login());
      } else if (!auth.isOnboarded) {
        router.replace(routes.onboarding());
      }
    }
  }, [auth.ready, auth.isAuthenticated, auth.isOnboarded, router]);

  if (!auth.ready || !auth.isAuthenticated || !auth.isOnboarded) {
    return <ProductLoadingShell pathname={pathname} />;
  }

  return (
    <FlowdekDataProvider>
      <MemberDirectoryProvider>
        <WorkspaceProvider>
          <ConfirmProvider>
            <ProductShellInner onLogout={auth.logout} modal={modal}>
              {children}
            </ProductShellInner>
            <Toaster />
          </ConfirmProvider>
        </WorkspaceProvider>
      </MemberDirectoryProvider>
    </FlowdekDataProvider>
  );
}

function ProductShellInner({ children, modal, onLogout }: { children: React.ReactNode; modal?: React.ReactNode; onLogout: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const params = useParams();

  const { isMobile, ready: viewportReady } = useViewport();
  const wsHook = useWorkspaces();

  const topBarRef = useRef<TopBarHandle>(null);

  const state = useFlowDeck();
  const myTasksBadge = useMyTasksBadge();
  const {
    project, tasks, gridActions,
    searchQuery, projectMenuOpen, sidebarOpen, moreMenuOpen,
    projects, searchFilters, setSearchFilters, activeFilterCount, clearFilters,
  } = state;

  // Extract route parameters; keyboard shortcuts scope themselves via
  // pathname-derived flags (no view-id strings anywhere).
  const routeProjectId = getSingleParam(params?.projectId);
  const createProjectId = routeProjectId || state.currentProjectId;
  const isTalentRoute = pathname.startsWith('/talent');

  // Fetch real project members for the current route so the BulkActionBar
  // assign popover + the TopBar avatar stack + assignee selectors all see
  // real member data. The result is also registered into the global
  // MemberDirectory via the hook.
  const { members: routeProjectMembers } = useProjectMembers(routeProjectId);

  // Keyboard shortcut listeners
  useKeyboardShortcuts({
    isSheetRoute: isProjectSheetPath(pathname),
    searchQuery,
    selectedIds: state.selectedIds,
    onToggleComplete: (id) => routeProjectId && state.toggleComplete(routeProjectId, id),
    onIndent: () => routeProjectId && gridActions.onIndent(routeProjectId),
    onOutdent: () => routeProjectId && gridActions.onOutdent(routeProjectId),
    onDelete: () => routeProjectId && gridActions.onDeleteSelected(routeProjectId),
    onShowNewTask: () => {
      if (createProjectId) router.push(routes.newTask(createProjectId)); else router.push(routes.newProject());
    },
    onSearchFocus: () => topBarRef.current?.focusSearch(),
    onShowShortcuts: () => router.push(routes.shortcuts()),
    onOpenCommandPalette: () => router.push(routes.command()),
    onDuplicate: () => {
      if (state.selectedIds.size === 1) {
        const singleId = [...state.selectedIds][0];
        if (routeProjectId) {
          router.push(routes.taskDuplicate(routeProjectId, singleId));
        }
      }
    },
  });

  // Project switch preserves the current section where it is safe
  // (replaceProjectInPath collapses resource-id tails that would 404).
  const handleOpenProject = (projId: string) => {
    state.openProject(projId);
    state.setProjectMenuOpen(false);
    router.push(replaceProjectInPath(pathname, projId));
  };

  // Reserve the nav height plus the iOS home-indicator inset so content is
  // never overlapped (audit H-27).
  const bottomNavHeight = isMobile ? 'calc(64px + env(safe-area-inset-bottom, 0px))' : 0;
  const topbarHeight = isMobile ? 52 : 56;

  // Wrong-shell flash guard (audit Table 4.1): the shell forks desktop
  // (Sidebar) vs mobile (BottomNav) chrome. Until the viewport has been
  // measured on the client, `isMobile` comes from the hard-coded server
  // guess — committing that fork painted phones the desktop shell for a
  // frame. Hold the neutral skeleton for that one frame instead.
  if (!viewportReady) {
    return <ProductLoadingShell pathname={pathname} />;
  }

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
      {/* Skip link: first focusable element, lets keyboard users bypass the
          whole nav chrome on every page (audit H-29). */}
      <a
        href="#main-content"
        className="fixed top-[-48px] left-3 z-[10000] rounded-lg bg-foreground px-4 py-2.5 text-[13px] font-bold text-background no-underline transition-[top] duration-150 focus:top-3"
      >
        Skip to content
      </a>
      {!isMobile && (
        <Sidebar
          project={project}
          projects={projects}
          onOpenProject={handleOpenProject}
          pendingMyTasks={myTasksBadge}
          onLogout={onLogout}
          workspaces={wsHook.workspaces}
          selectedWorkspace={wsHook.selectedWorkspace}
          onSelectWorkspace={wsHook.setSelectedWorkspace}
        />
      )}

      {isMobile && (
        <MobileSidebar
          open={sidebarOpen}
          onClose={() => state.setSidebarOpen(false)}
          project={project}
          bottomNavHeight={bottomNavHeight}
          pendingMyTasks={myTasksBadge}
          workspaces={wsHook.workspaces}
          selectedWorkspace={wsHook.selectedWorkspace}
          onSelectWorkspace={wsHook.setSelectedWorkspace}
          onLogout={onLogout}
        />
      )}

      <div className="flex h-dvh min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          ref={topBarRef}
          isMobile={isMobile}
          project={project}
          projects={projects}
          searchQuery={searchQuery}
          projectMenuOpen={projectMenuOpen}
          topbarHeight={topbarHeight}
          searchFilters={searchFilters}
          activeFilterCount={activeFilterCount}
          tags={state.tags}
          onToggleSidebar={() => state.setSidebarOpen(o => !o)}
          onToggleProjectMenu={() => state.setProjectMenuOpen(o => !o)}
          onOpenProject={handleOpenProject}
          onShowNewTask={() => {
            if (createProjectId) router.push(routes.newTask(createProjectId)); else router.push(routes.newProject());
          }}
          onShowNewProject={() => router.push(routes.newProject())}
          onSearchChange={state.setSearchQuery}
          onSearchFiltersChange={setSearchFilters}
          onClearFilters={clearFilters}
          onLogout={onLogout}
        />

        {isMobile && (
          <MobileSearchRow
            project={project}
            searchQuery={searchQuery}
            onChange={state.setSearchQuery}
            filters={searchFilters}
            onFiltersChange={setSearchFilters}
            onClearFilters={clearFilters}
            activeFilterCount={activeFilterCount}
            tags={state.tags}
            members={routeProjectMembers}
          />
        )}

        <main
          id="main-content"
          className={
            'flex min-w-0 max-w-full flex-1 flex-col overflow-y-auto overflow-x-auto min-h-0 ' +
            (isTalentRoute
              ? ''
              : isMobile
                ? 'px-3 pt-3 pb-0'
                : 'px-8 pt-7 pb-10')
          }
          style={isMobile ? { paddingBottom: state.selectedIds.size > 0 && routeProjectId ? 'calc(144px + env(safe-area-inset-bottom,0px))' : bottomNavHeight } : undefined}
        >
          <PageExample />
          {children}
        </main>
        {state.showNewTask && routeProjectId && (
          <NewTaskModal
            projectStart={state.projects[routeProjectId]?.start || ''}
            projectName={state.projects[routeProjectId]?.name}
            sections={state.sectionsByProject[routeProjectId] || []}
            tasks={state.tasksByProject[routeProjectId] || []}
            tags={state.tagsByProject[routeProjectId] || []}
            members={routeProjectMembers}
            onClose={() => state.setShowNewTask(false)}
            onCreate={async (input) => {
              const id = await state.addTask(routeProjectId, input);
              if (id) { state.setShowNewTask(false); router.push(routes.task(routeProjectId, id)); }
              return id;
            }}
          />
        )}
        {modal}

        {isMobile && (
          <BottomNav project={project} onOpenMore={() => state.setMoreMenuOpen(o => !o)} />
        )}
        {isMobile && moreMenuOpen && (
          <MoreMenu onClose={() => state.setMoreMenuOpen(false)} project={project} />
        )}
      </div>

      {/* Global Selection Action Bar */}
      {state.selectedIds.size > 0 && routeProjectId && (
        <BulkActionBar
          count={state.selectedIds.size}
          onClearSelection={() => state.setSelectedIds(new Set())}
          onBulkAssign={(pid, memberId) => state.bulkAssign(pid, state.selectedIds, memberId)}
          onSetPriority={(pid, priority) => state.bulkSetPriority(pid, state.selectedIds, priority as TaskPriority)}
          onComplete={(pid) => state.bulkComplete(pid, state.selectedIds)}
          onDelete={(pid) => state.removeTasksBulk(pid, state.selectedIds)}
          onLink={(pid) => gridActions.onLink(pid)}
          onUnlink={(pid) => gridActions.onUnlink(pid)}
          onBold={(pid) => gridActions.onToggleBold(pid)}
          onMilestone={(pid) => gridActions.onToggleMilestone(pid)}
          onAttachFiles={(pid, files) => gridActions.onAttachFiles(pid, files)}
          onDuplicateBulk={(pid) => state.duplicateTasksBulk(pid, state.selectedIds)}
          onBulkSetDueDate={(pid, date) => state.bulkSetDueDate(pid, state.selectedIds, date)}
          onBulkAddTag={(pid, tagId) => state.bulkAddTag(pid, state.selectedIds, tagId)}
          onBulkRemoveTag={(pid, tagId) => state.bulkRemoveTag(pid, state.selectedIds, tagId)}
          onBulkSetStatus={(pid, status) => state.bulkSetStatus(pid, state.selectedIds, status)}
          onBulkMoveToProject={(pid, targetProjectId) => state.moveTasksToProjectBulk(pid, state.selectedIds, targetProjectId)}
          tags={state.tags}
          projects={projects}
          members={routeProjectMembers}
          currentProjectId={routeProjectId}
        />
      )}
    </div>
  );
}

/**
 * Keep the content placeholder aligned with the destination route while the
 * shared product shell validates auth or measures the viewport. This prevents
 * the projects portfolio from briefly displaying an unrelated overview
 * skeleton before its own data request starts.
 */
function ProductLoadingShell({ pathname }: { pathname: string }) {
  const content = pathname === routes.projects() ? <ProjectListSkeleton /> : undefined;
  return <ProductShellSkeleton content={content} />;
}
