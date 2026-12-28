'use client';

import React, { forwardRef, useImperativeHandle, useRef, useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Menu, Search, Plus, ChevronDown, SlidersHorizontal, LogOut, Settings, UserPlus, LifeBuoy, MessageSquarePlus, MonitorDown } from 'lucide-react';
import { FeedbackDialog } from '@/features/support/FeedbackDialog';
import { InstallAppDialog } from '@/features/pwa/InstallAppDialog';
import { useInstallState } from '@/features/pwa/useInstallState';
import { NotificationBell } from './NotificationBell';
import { GlobalSearch } from '../ui/GlobalSearch';
import { type SearchFilters } from '@/features/core/model';
import { Avatar, SearchFilterPanel, useProjectMembers } from '../ui';
import { useAuth } from '../auth';
import { dataColorStyle } from '@/features/core/model/palette';
import { routes } from '@/shared/navigation/routes';
import { OPEN_GLOBAL_SEARCH_EVENT } from '@/shared/navigation/global-search-event';
import type { Project, Tag } from '@/features/core/model';
import { cn } from '@/lib/utils';

export interface TopBarHandle { focusSearch: () => void; }

/** Teammates shown in the project member stack before it collapses into "+N". */
const MEMBER_STACK_LIMIT = 4;

/**
 * Product shell top bar.
 *
 * The former `activeView` prop was declared but never read — dropped. The
 * user avatar color is account data, so it uses the CSS-variable bridge.
 */
export const TopBar = forwardRef<TopBarHandle, {
  isMobile: boolean; project: Project | null; projects: Record<string, Project>;
  searchQuery: string; projectMenuOpen: boolean; topbarHeight: number;
  searchFilters: SearchFilters; activeFilterCount: number; tags: Tag[];
  onToggleSidebar: () => void; onToggleProjectMenu: () => void; onOpenProject: (id: string) => void;
  onShowNewTask: () => void; onShowNewProject: () => void; onSearchChange: (q: string) => void;
  onSearchFiltersChange: (f: SearchFilters) => void; onClearFilters: () => void;
  onLogout?: () => void;
  /** Title shown when no project is open (e.g. "All Projects", "Talent Network", "Home"). */
  sectionTitle: string;
  /**
   * Freelancer accounts have no workspace: no project menu, project search,
   * New Project/Task button or navigation drawer (their bottom bar has it all).
   */
  freelancerView?: boolean;
}>(function TopBar({ isMobile, project, projects, searchQuery, projectMenuOpen, topbarHeight,
  searchFilters, activeFilterCount, tags,
  onToggleSidebar, onToggleProjectMenu, onOpenProject,
  onShowNewTask, onShowNewProject, onSearchChange, onSearchFiltersChange, onClearFilters,
  onLogout, sectionTitle, freelancerView = false,
}, ref) {
  const router = useRouter();
  const searchRef = useRef<HTMLInputElement>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const installState = useInstallState();
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({ focusSearch: () => searchRef.current?.focus() }), []);

  // Real authenticated user identity — replaces the hard-coded
  // teamById[CURRENT_USER_ID] lookup.
  const auth = useAuth();
  const me = auth.user;
  const myName = me?.name ?? 'User';
  const myRole = me?.role ?? '';
  const initials = myName.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase();

  // The member stack shows the people you share this project with. You are
  // left out because your own avatar already opens the account menu at the
  // far right; showing it twice read as two identical profile buttons.
  const { members: projectMembers } = useProjectMembers(project?.id ?? null);
  const teammates = useMemo(() => projectMembers.filter(m => m.id !== me?.id), [projectMembers, me?.id]);
  const avatarStack = teammates.slice(0, MEMBER_STACK_LIMIT);
  const hiddenTeammates = teammates.length - avatarStack.length;
  const memberStackLabel = teammates.length === 1
    ? 'You and 1 other person are on this project. Manage who has access.'
    : `You and ${teammates.length} other people are on this project. Manage who has access.`;

  // Ctrl/Cmd+K is owned by the command palette (useKeyboardShortcuts). The
  // global search opens only when the palette asks for it, so the two
  // overlays can never stack on top of each other again.
  useEffect(() => {
    const open = () => setGlobalSearchOpen(true);
    window.addEventListener(OPEN_GLOBAL_SEARCH_EVENT, open);
    return () => window.removeEventListener(OPEN_GLOBAL_SEARCH_EVENT, open);
  }, []);

  // Close user menu on outside click
  useEffect(() => {
    if (!userMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [userMenuOpen]);

  return (
    <header
      style={{ height: topbarHeight /* dynamic: prop-driven height */ }}
      className={cn(
        'relative z-50 flex shrink-0 items-center border-b border-border bg-card',
        isMobile ? 'gap-2 px-3' : 'gap-4 px-7',
      )}
    >
      {isMobile && !freelancerView && (
        <button onClick={onToggleSidebar} aria-label="Open navigation menu" className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-btn p-1.5 text-foreground">
          <Menu size={20} strokeWidth={1.8} />
        </button>
      )}

      {project && !freelancerView ? (
        <div className="relative min-w-0 flex-1">
          <button onClick={onToggleProjectMenu} aria-expanded={projectMenuOpen} className={cn(
            'flex min-w-0 cursor-pointer items-center gap-2 border-0 bg-none p-0 py-1 font-bold tracking-[-0.3px]',
            isMobile ? 'max-w-full text-sm' : 'text-base',
          )}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-[4px] bg-(--data-color)" style={dataColorStyle(project.color)} />
            <span className="truncate text-foreground">{project.name}</span>
            <ChevronDown size={14} className="shrink-0 text-muted-foreground" />
          </button>
          {projectMenuOpen && (
            <div className="absolute top-10 left-0 z-20 origin-top-left animate-motion-pop-in max-h-[65dvh] overflow-y-auto w-[min(260px,calc(100vw-80px))] rounded-2xl border border-border bg-card p-1.5 shadow-card-lg">
              {Object.values(projects).map(p => (
                <button key={p.id} onClick={() => onOpenProject(p.id)} className={cn(
                  'flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-btn border-0 text-left text-[13.5px] text-foreground',
                  isMobile ? 'px-3.5 py-3' : 'px-3 py-2.5',
                  p.id === project.id ? 'bg-accent' : 'hover:bg-secondary',
                )}>
                  <span className="h-2 w-2 shrink-0 rounded-[3px] bg-(--data-color)" style={dataColorStyle(p.color)} /> {p.name}
                </button>
              ))}
              <div className="mx-1.5 my-1.5 h-px bg-border" />
              <button onClick={() => { onToggleProjectMenu(); onShowNewProject(); }} className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-btn border-0 bg-transparent text-left text-[13.5px] font-semibold text-primary">
                <Plus size={14} strokeWidth={2} /> New project
              </button>
              <div className="mx-1.5 my-1.5 h-px bg-border" />
              <Link onClick={onToggleProjectMenu} href={routes.settings()} className="flex min-h-11 w-full items-center gap-2 rounded-btn text-left text-[13.5px] font-medium text-foreground">
                <Settings size={14} strokeWidth={1.8} className="text-primary" /> Workspace Settings
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className={cn('font-bold tracking-[-0.3px] text-foreground', isMobile ? 'text-sm' : 'text-base')}>{sectionTitle}</div>
      )}

      {!isMobile && !freelancerView && (
        <div className="flex max-w-[360px] flex-1 items-center gap-2 rounded-btn border border-border bg-muted px-3.5 py-2">
          <Search size={15} className="text-ink-faint" strokeWidth={1.8} />
          <input ref={searchRef} placeholder={project ? 'Search tasks or people\u2026' : 'Search projects\u2026'} value={searchQuery}
            onChange={e => onSearchChange(e.target.value)}
            className="w-full border-0 bg-transparent text-[13px] text-foreground outline-none"
          />
          {project && (
            <div className="relative ml-auto">
              <button onClick={() => setFilterOpen(o => !o)} aria-expanded={filterOpen} className={cn(
                'relative flex cursor-pointer items-center rounded-lg p-1 transition-colors',
                activeFilterCount > 0 ? 'text-primary' : 'text-ink-faint',
              )}>
                <SlidersHorizontal size={15} strokeWidth={1.8} />
                {activeFilterCount > 0 && (
                  <span className="absolute -top-0.5 -right-1 flex h-[15px] w-[15px] items-center justify-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground">{activeFilterCount}</span>
                )}
              </button>
              <SearchFilterPanel open={filterOpen} onClose={() => setFilterOpen(false)} filters={searchFilters} onChange={onSearchFiltersChange} onClear={onClearFilters} activeFilterCount={activeFilterCount} tags={tags} members={projectMembers} />
            </div>
          )}
        </div>
      )}

      <div className={cn('ml-auto flex items-center', isMobile ? 'gap-1' : 'gap-3')}>
        {/* Project sharing: teammates' avatars, or an Invite button when you're alone. Opens the Share dialog. */}
        {!isMobile && project && !freelancerView && (
          teammates.length > 0 ? (
            <Link
              href={routes.projectShare(project.id)}
              title={memberStackLabel}
              aria-label={memberStackLabel}
              className="flex items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {avatarStack.map((t, i) => (
                <span key={t.id} className={cn('rounded-full border-2 border-card shadow-sm', i > 0 && '-ml-2')}>
                  <Avatar id={t.id} size={30} />
                </span>
              ))}
              {hiddenTeammates > 0 && (
                <span className="-ml-2 flex h-[34px] min-w-[34px] items-center justify-center rounded-full border-2 border-card bg-muted px-1 text-[11px] font-bold text-foreground">
                  +{hiddenTeammates}
                </span>
              )}
            </Link>
          ) : (
            <Link
              href={routes.projectShare(project.id)}
              title="Invite people to this project"
              className="flex shrink-0 items-center gap-1.5 rounded-btn border border-border bg-card px-3 py-2 text-[13px] font-semibold text-foreground hover:bg-muted"
            >
              <UserPlus size={15} strokeWidth={2} /> Invite
            </Link>
          )
        )}
        {!freelancerView && <button onClick={() => project ? onShowNewTask() : onShowNewProject()} aria-label={project ? 'New task' : 'New project'} className={cn(
          'flex shrink-0 cursor-pointer items-center gap-1.5 rounded-btn border-0 bg-primary text-[13px] font-semibold text-primary-foreground shadow-[0_1px_3px_rgba(254,128,41,0.3)] transition-colors hover:bg-accent-dark',
          isMobile ? 'h-[38px] px-3' : 'px-4 py-2.5',
        )}>
          <Plus size={15} strokeWidth={2} /> {!isMobile && (project ? 'New Task' : 'New Project')}
        </button>}

        {/* Notification bell */}
        <NotificationBell />

        {/* User avatar + settings/logout menu */}
        <div ref={userMenuRef} className="relative">
          <button
            onClick={() => setUserMenuOpen(o => !o)}
            title={`${myName}: account menu`}
            aria-label={`${myName}: account menu`}
            aria-haspopup="menu"
            aria-expanded={userMenuOpen}
            className={cn(
              'flex shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-card bg-(--data-color) font-extrabold text-white shadow-[0_1px_3px_rgba(0,0,0,0.12)] outline-none p-0',
              isMobile ? 'h-[34px] w-[34px] text-xs' : 'h-9 w-9 text-[13px]',
            )}
            style={dataColorStyle(me?.avatarColor ?? '#C2410C')}
          >
            {initials}
          </button>
          {userMenuOpen && (
            <div className={cn(
              'absolute right-0 z-30 origin-top-right animate-motion-pop-in overflow-hidden rounded-xl border border-border bg-card p-1.5 shadow-card-lg',
              isMobile ? 'top-[42px] w-[180px]' : 'top-[46px] w-[200px]',
            )}>
              {/* User info header */}
              <div className="mb-1 border-b border-border px-3 py-2.5">
                <div className="text-[13px] font-bold text-foreground">{myName}</div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">{myRole || 'Member'}</div>
              </div>
              <Link
                href={routes.settings()}
                onClick={() => setUserMenuOpen(false)}
                className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium text-foreground"
              >
                <Settings size={15} strokeWidth={1.8} className="text-primary" />
                {freelancerView ? 'Account settings' : 'Workspace Settings'}
              </Link>
              <Link
                href={routes.help()}
                onClick={() => setUserMenuOpen(false)}
                className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium text-foreground"
              >
                <LifeBuoy size={15} strokeWidth={1.8} className="text-primary" />
                Help and support
              </Link>
              <button
                type="button"
                onClick={() => { setUserMenuOpen(false); setFeedbackOpen(true); }}
                className="flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg border-0 bg-transparent px-3 py-2.5 text-left text-[13px] font-medium text-foreground"
              >
                <MessageSquarePlus size={15} strokeWidth={1.8} className="text-primary" />
                Send feedback
              </button>
              {/* Only where this device can install it (or needs the iPhone steps). */}
              {(installState === 'available' || installState === 'ios') && (
                <button
                  type="button"
                  onClick={() => { setUserMenuOpen(false); setInstallOpen(true); }}
                  className="flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg border-0 bg-transparent px-3 py-2.5 text-left text-[13px] font-medium text-foreground"
                >
                  <MonitorDown size={15} strokeWidth={1.8} className="text-primary" />
                  Install app
                </button>
              )}
              {onLogout && (
                <>
                  <div className="my-1 h-px bg-border" />
                  <button
                    onClick={() => { setUserMenuOpen(false); onLogout(); }}
                    className="flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg border-0 bg-transparent px-3 py-2.5 text-left text-[13px] font-medium text-red"
                  >
                    <LogOut size={15} strokeWidth={1.8} />
                    Sign out
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Global search overlay */}
      <GlobalSearch open={globalSearchOpen} onClose={() => setGlobalSearchOpen(false)} />
      <FeedbackDialog open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      <InstallAppDialog open={installOpen} onClose={() => setInstallOpen(false)} />
    </header>
  );
});
