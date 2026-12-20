'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutGrid, Sun, Moon, Star, Archive, LogOut, Settings } from 'lucide-react';
import { Avatar } from '../ui';
import { useThemeMode } from '../../hooks/useThemeMode';
import { useAuth } from '../auth';
import { NAV, isNavItemActive, type NavItem } from './navItems';
import { WorkspaceSelector } from './WorkspaceSelector';
import { routes } from '@/shared/navigation/routes';
import type { WorkspaceSummary } from '../../hooks/useWorkspaces';
import type { Project } from '@/features/core/model';
import { cn } from '@/lib/utils';

/** Shared class strings for the sidebar's nav rows (dark chrome tokens). */
const NAV_ROW = 'relative flex w-full items-center gap-2.5 rounded-btn px-3 py-2.5 text-left text-[13.5px] font-medium transition-colors duration-150';
const NAV_ROW_ACTIVE = 'bg-sidebar-active-bg font-semibold text-white';
const NAV_ROW_IDLE = 'text-sidebar-muted hover:bg-sidebar-hover hover:text-white';

/** Workspace-level "All Projects" entry (exact-match active state). */
const ALL_PROJECTS_ITEM: NavItem = { id: 'projects', label: 'All Projects', icon: LayoutGrid, href: () => routes.projects() };

/**
 * Desktop navigation rail.
 *
 * Navigation is real `<Link>` routing — no view-id callbacks. Active state is
 * derived from the pathname via `isNavItemActive`; favorite and archived
 * projects open through `onOpenProject` (the shell's project-switch handler,
 * which preserves the current section via `replaceProjectInPath`).
 */
export function Sidebar({ project, projects, onOpenProject, pendingMyTasks = 0, onToggleFavorite, onArchive, onLogout, workspaces, selectedWorkspace, onSelectWorkspace }: {
  project: Project | null;
  projects: Record<string, Project>;
  onOpenProject: (projectId: string) => void;
  pendingMyTasks?: number;
  onToggleFavorite?: (id: string) => void;
  onArchive?: (id: string) => void;
  onLogout?: () => void;
  workspaces?: WorkspaceSummary[];
  selectedWorkspace?: WorkspaceSummary | null;
  onSelectWorkspace?: (id: string) => void;
}) {
  const pathname = usePathname();
  const { isDark, toggle } = useThemeMode();
  const auth = useAuth();
  const [showArchived, setShowArchived] = useState(false);

  // Real authenticated user identity — replaces the hard-coded
  // `<Avatar id="u5" />` + "Wale Johnson" demo label.
  const me = auth.user;
  const myName = me?.name ?? 'User';
  const myRole = me?.role ?? 'Signed in';
  const myUserId = me?.id ?? '';

  const favoriteProjects = Object.values(projects).filter(p => p.isFavorite && !p.isArchived);
  const archivedProjects = Object.values(projects).filter(p => p.isArchived);

  const projectId = project?.id;
  const isActive = (item: NavItem) => isNavItemActive(item, pathname, projectId ?? undefined);

  return (
    <aside className="flex h-full min-h-0 w-[248px] shrink-0 flex-col overflow-y-auto bg-sidebar">
      <div className="flex items-center gap-2.5 px-5 pt-6 pb-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-linear-to-br from-[#FE8029] to-[#FF9F5A] shadow-[0_2px_8px_rgba(254,128,41,0.3)]">
          <div className="h-3 w-3 rounded-[4px] bg-white" />
        </div>
        <span className="text-lg font-bold tracking-[-0.5px] text-white">Swifter Manager</span>
      </div>

      {/* Workspace selector — establishes the tenant context */}
      {onSelectWorkspace && (
        <WorkspaceSelector
          workspaces={workspaces ?? []}
          selectedWorkspace={selectedWorkspace ?? (workspaces && workspaces.length > 0 ? workspaces[0] : null)}
          onSelect={onSelectWorkspace}
        />
      )}

      <div className="px-3 pb-2">
        <Link href={ALL_PROJECTS_ITEM.href()} aria-current={isActive(ALL_PROJECTS_ITEM) ? 'page' : undefined} className={cn(NAV_ROW, isActive(ALL_PROJECTS_ITEM) ? NAV_ROW_ACTIVE : NAV_ROW_IDLE)}>
          {isActive(ALL_PROJECTS_ITEM) && <span className="absolute right-3 h-1.5 w-1.5 rounded-full bg-sidebar-active-dot" />}
          <LayoutGrid size={16} strokeWidth={1.8} /> All Projects
        </Link>
      </div>

      {/* Favorites section */}
      {favoriteProjects.length > 0 && (
        <>
          <div className="mx-5 mt-1 mb-1.5 border-t border-sidebar-divider" />
          <div className="flex items-center gap-1.5 px-5 pb-1.5 text-[11px] font-semibold tracking-[0.8px] text-sidebar-dim uppercase">
            <Star size={11} className="fill-sidebar-dim" /> Favorites
          </div>
          <div className="flex flex-col gap-px px-3">
            {favoriteProjects.map(p => (
              <button key={p.id} onClick={() => onOpenProject(p.id)} className={cn(NAV_ROW, NAV_ROW_IDLE, 'py-2 text-[13px]')}>
                <span className="h-2 w-2 shrink-0 rounded-[3px] bg-(--data-color)" style={{ '--data-color': p.color /* dynamic: data-driven color */ } as React.CSSProperties} />
                <span className="flex-1 truncate">{p.name}</span>
                <Star size={13} className="shrink-0 fill-[#FBBF24] text-[#FBBF24]" />
              </button>
            ))}
          </div>
        </>
      )}

      <div className="mx-5 mt-1 mb-2.5 border-t border-sidebar-divider" />

      {project && (
        <div className="flex items-center gap-2 px-5 pb-2.5 text-[11px] font-semibold tracking-[0.8px] text-sidebar-dim uppercase">
          <span className="h-2 w-2 shrink-0 rounded-[3px] bg-(--data-color)" style={{ '--data-color': project.color /* dynamic: data-driven color */ } as React.CSSProperties} />
          <span className="truncate">{project.name}</span>
        </div>
      )}

      <nav className="flex flex-col gap-0.5 px-3 py-1">
        {NAV.map(n => {
          const Icon = n.icon;
          const active = isActive(n);
          const disabled = n.requiresProject && !project;
          return (
            <Link
              key={n.id}
              href={n.href(projectId ?? undefined)}
              aria-disabled={disabled}
              aria-current={active ? 'page' : undefined}
              onClick={e => { if (disabled) e.preventDefault(); }}
              className={cn(
                NAV_ROW,
                disabled ? 'cursor-not-allowed text-ink-faint opacity-50' : active ? NAV_ROW_ACTIVE : NAV_ROW_IDLE,
              )}
            >
              {active && <span className="absolute right-3 h-1.5 w-1.5 rounded-full bg-sidebar-active-dot" />}
              {n.id === 'mytasks' && pendingMyTasks > 0 && !active && (
                <span className="absolute right-3 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent-bright px-1 text-[10px] font-bold text-white">{pendingMyTasks}</span>
              )}
              <Icon size={16} strokeWidth={1.8} /> {n.label}
            </Link>
          );
        })}
      </nav>

      <div className="flex-1" />

      {/* Archived projects */}
      {archivedProjects.length > 0 && (
        <>
          <div className="mx-5 mt-1 mb-1.5 border-t border-sidebar-divider" />
          <button onClick={() => setShowArchived(o => !o)} className="flex w-full cursor-pointer items-center gap-2.5 px-5 py-2 text-left text-[11px] font-semibold tracking-[0.8px] text-sidebar-dim uppercase">
            <Archive size={11} /> Archived ({archivedProjects.length})
          </button>
          {showArchived && (
            <div className="flex flex-col gap-px px-3 pt-0.5 pb-1.5">
              {archivedProjects.map(p => (
                <button key={p.id} onClick={() => onOpenProject(p.id)} className={cn(NAV_ROW, 'cursor-pointer py-2 text-[12.5px] text-sidebar-dim opacity-70 hover:bg-sidebar-hover')}>
                  <span className="h-2 w-2 shrink-0 rounded-[3px] bg-(--data-color) opacity-60" style={{ '--data-color': p.color /* dynamic: data-driven color */ } as React.CSSProperties} />
                  <span className="flex-1 truncate line-through">{p.name}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <div className="border-t border-sidebar-divider px-4 pt-4 pb-5">
        <div className="flex items-center gap-2.5">
          <div className="rounded-full border-2 border-white/15">
            {myUserId ? <Avatar id={myUserId} size={32} /> : (
              <div
                className="flex h-8 w-8 items-center justify-center rounded-full bg-(--data-color) text-xs font-bold text-white"
                style={{ '--data-color': me?.avatarColor ?? '#C2410C' /* dynamic: data-driven color */ } as React.CSSProperties}
              >
                {myName.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase()}
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold text-white">{myName}</div>
            <div className="truncate text-[11.5px] text-sidebar-dim">{myRole}</div>
          </div>
          <div className="flex items-center gap-1.5">
            <IconGhostButton href={routes.settings()} title="Workspace Settings"><Settings size={16} strokeWidth={1.8} /></IconGhostButton>
            <IconGhostButton title={isDark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={toggle}>
              {isDark ? <Sun size={16} strokeWidth={1.8} /> : <Moon size={16} strokeWidth={1.8} />}
            </IconGhostButton>
            {onLogout && (
              <IconGhostButton title="Sign out" onClick={onLogout}><LogOut size={16} strokeWidth={1.8} /></IconGhostButton>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}

/**
 * Sidebar footer icon button. `href` renders a router Link; otherwise it is
 * a plain action button. Both variants share the ghost-on-dark styling.
 */
function IconGhostButton({ children, title, onClick, href }: { children: React.ReactNode; title: string; onClick?: () => void; href?: string }) {
  const cls = 'flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-btn bg-sidebar-hover text-sidebar-muted transition-colors hover:text-white';
  if (href) {
    return <Link href={href} title={title} className={cls}>{children}</Link>;
  }
  return <button onClick={onClick} title={title} className={cls}>{children}</button>;
}
