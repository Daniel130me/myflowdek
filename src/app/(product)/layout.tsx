'use client';

import React, { useEffect, useRef } from 'react';
import { usePathname, useRouter, useParams, useSelectedLayoutSegments } from 'next/navigation';
import { type TaskPriority } from '@/features/core/model';
import { useViewport } from '@/features/core/hooks/useViewport';
import { useWorkspaces } from '@/features/core/hooks/useWorkspaces';
import { useKeyboardShortcuts } from '@/features/core/hooks/useKeyboardShortcuts';
import { AppDataProvider } from '@/providers/AppDataProvider';
import { WorkspaceProvider } from '@/providers/WorkspaceProvider';
import { MemberDirectoryProvider, useProjectMembers, ConfirmProvider } from '@/features/core/components/ui';
import { useAuth } from '@/features/core/components/auth';
import { useMyTasksBadge } from '@/features/core/hooks/useMyTasksBadge';
import { useSyncTimeZone } from '@/features/core/hooks/useSyncTimeZone';
import { useUsageTracking } from '@/features/core/hooks/useUsageTracking';
import {
  Sidebar, MobileSidebar, TopBar, MobileSearchRow, BottomNav, MoreMenu,
} from '@/features/core/components/layout';
import { sectionTitleFor } from '@/features/core/components/layout/navItems';
import { FreelancerSidebar, FreelancerBottomNav } from '@/features/talent/freelancer/FreelancerChrome';
import { FreelancerNoWorkspace } from '@/features/talent/freelancer/FreelancerNoWorkspace';
import { BulkActionBar } from '@/features/core/components/ui';
import { PageExample } from '@/features/core/components/ui/PageExample';
import { useAppStore } from '@/features/core/store/useAppStore';
import { routes, replaceProjectInPath, isProjectSheetPath } from '@/shared/navigation/routes';
import { withRedirectParam } from '@/shared/navigation/safe-redirect';
import { onboardingRouteFor } from '@/shared/navigation/home-route';
import { getSingleParam } from '@/shared/utils/routeParams';
import type { TopBarHandle } from '@/features/core/components/layout/TopBar';
import { Toaster } from '@/components/ui/sonner';
import { OfflineBanner } from '@/features/pwa/OfflineBanner';
import { useFadeOnChange } from '@/shared/motion/useFadeOnChange';
import { ProductShellSkeleton } from '@/components/ui/skeleton';
import { skeletonForPath } from '@/components/ui/route-skeleton';

/**
 * Authenticated product shell.
 *
 * Theme (light/dark) is owned by next-themes at the root layout — the `.dark`
 * class on <html> drives every token via Tailwind's dark: variants, so this
 * shell carries no theme state at all.
 */
/** Current path + query + hash, used as the post-auth return target. */
function currentLocation(): string {
  const { pathname, search, hash } = window.location;
  return `${pathname}${search}${hash}`;
}

export default function ProductLayout({ children, modal }: { children: React.ReactNode; modal?: React.ReactNode }) {
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  // Keep the person's time zone current so "today" and 9am follow their clock.
  useSyncTimeZone(auth.ready && auth.isAuthenticated);
  // First-party usage counts for the admin page (area keys only, once a day each).
  useUsageTracking(pathname, auth.ready && auth.isAuthenticated);

  useEffect(() => {
    if (auth.ready) {
      if (!auth.isAuthenticated) {
        // Keep the page the visitor asked for (a shared task link, an email
        // link) so they land back on it after signing in / onboarding.
        router.replace(withRedirectParam(routes.login(), currentLocation()));
      } else if (!auth.isOnboarded) {
        router.replace(withRedirectParam(onboardingRouteFor(auth.accountFocus), currentLocation()));
      }
    }
  }, [auth.ready, auth.isAuthenticated, auth.isOnboarded, auth.accountFocus, router]);

  if (!auth.ready || !auth.isAuthenticated || !auth.isOnboarded) {
    return <ProductLoadingShell pathname={pathname} />;
  }

  return (
    <AppDataProvider>
      <MemberDirectoryProvider>
        <WorkspaceProvider>
          <ConfirmProvider>
            <ProductShellInner onLogout={auth.logout} modal={modal} freelancerView={auth.accountFocus === 'FREELANCE'}>
              {children}
            </ProductShellInner>
            <Toaster />
          </ConfirmProvider>
        </WorkspaceProvider>
      </MemberDirectoryProvider>
    </AppDataProvider>
  );
}

/**
 * `freelancerView`: the account signed up to find freelance work and has no
 * workspace, so the shell shows freelancer navigation instead of projects.
 */
function ProductShellInner({ children, modal, onLogout, freelancerView }: { children: React.ReactNode; modal?: React.ReactNode; onLogout: () => void; freelancerView: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const params = useParams();

  const { isMobile, ready: viewportReady } = useViewport();
  const wsHook = useWorkspaces();

  const topBarRef = useRef<TopBarHandle>(null);

  // Fade the page in when the page itself changes. The segments come from the
  // `children` slot only, so opening a task, file or dialog in the @modal
  // slot leaves the page behind it still.
  const mainRef = useRef<HTMLElement>(null);
  const pageSegments = useSelectedLayoutSegments();
  useFadeOnChange(mainRef, pageSegments.join('/'));

  const state = useAppStore();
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
  // Legacy grid commands use a store flag; route them to the canonical task workspace.
  useEffect(() => {
    if (!state.showNewTask) return;
    state.setShowNewTask(false);
    if (createProjectId) router.push(routes.newTask(createProjectId));
  }, [state.showNewTask, state.setShowNewTask, createProjectId, router]);

  // Toolbar Share buttons (Sheet, Timeline, mobile sheet) set a request in the
  // store; open the project's Share dialog route for it, as above.
  useEffect(() => {
    const projectId = state.shareRequestProjectId;
    if (!projectId) return;
    state.setShareRequestProjectId(null);
    router.push(routes.projectShare(projectId));
  }, [state.shareRequestProjectId, state.setShareRequestProjectId, router]);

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
      // Freelancers have no workspace to create projects or tasks in.
      if (freelancerView) return;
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
      {!isMobile && freelancerView && <FreelancerSidebar onLogout={onLogout} />}

      {!isMobile && !freelancerView && (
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

      {isMobile && !freelancerView && (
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
          sectionTitle={sectionTitleFor(pathname, freelancerView)}
          freelancerView={freelancerView}
        />

        {isMobile && !freelancerView && (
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

        {/* Offline, or offline task changes still being sent. */}
        <OfflineBanner />

        <main
          ref={mainRef}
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
          {/* The projects portfolio needs a workspace; freelancers get the
              choice to start one instead of an empty, broken portfolio. */}
          {freelancerView && pathname === routes.projects() ? <FreelancerNoWorkspace /> : children}
        </main>
        {modal}

        {isMobile && freelancerView && <FreelancerBottomNav />}
        {isMobile && !freelancerView && (
          <BottomNav project={project} onOpenMore={() => state.setMoreMenuOpen(o => !o)} />
        )}
        {/* Stays mounted while closed so the sheet can slide away. */}
        {isMobile && !freelancerView && (
          <MoreMenu open={moreMenuOpen} onClose={() => state.setMoreMenuOpen(false)} project={project} />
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
  // Same content skeleton the page itself shows while loading its data.
  return <ProductShellSkeleton content={skeletonForPath(pathname)} />;
}
