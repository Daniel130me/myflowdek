'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutGrid, Menu, Sun, Moon, Settings, LogOut } from 'lucide-react';
import { Avatar } from '../ui';
import { Modal } from '../ui/Modal';
import { useThemeMode } from '../../hooks/useThemeMode';
import { useAuth } from '../auth';
import { NAV, isNavItemActive } from './navItems';
import { WorkspaceSelector } from './WorkspaceSelector';
import { routes } from '@/shared/navigation/routes';
import type { WorkspaceSummary } from '../../hooks/useWorkspaces';
import type { Project } from '@/features/core/model';
import { cn } from '@/lib/utils';

/** Shared class strings for the drawer's nav rows (dark chrome tokens). */
const NAV_ROW = 'relative flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-sm font-medium';
const NAV_ROW_ACTIVE = 'bg-sidebar-active-bg font-semibold text-white';
const NAV_ROW_IDLE = 'text-sidebar-muted hover:bg-sidebar-hover hover:text-white';

/**
 * Mobile navigation drawer.
 *
 * Real `<Link>` entries (no view-id callbacks); links close the drawer on
 * navigation. Project-scoped sections are disabled while no project is open
 * (audit H-12). Active state derives from the pathname.
 */
export function MobileSidebar({
  project,
  open,
  onClose,
  pendingMyTasks = 0,
  bottomNavHeight,
  workspaces,
  selectedWorkspace,
  onSelectWorkspace,
  onLogout,
}: {
  project: Project | null;
  open: boolean;
  onClose: () => void;
  /** Open tasks assigned to the current user — drives the My Tasks badge. */
  pendingMyTasks?: number;
  bottomNavHeight: number | string;
  workspaces?: WorkspaceSummary[];
  selectedWorkspace?: WorkspaceSummary | null;
  onSelectWorkspace?: (id: string) => void;
  onLogout?: () => void;
}) {
  const pathname = usePathname();
  const { isDark, toggle } = useThemeMode();
  const auth = useAuth();

  const me = auth.user;
  const myName = me?.name ?? 'User';
  const myRole = me?.role ?? 'Member';
  const myUserId = me?.id ?? '';

  const projectId = project?.id;
  const isActive = (id: string) => {
    const item = NAV.find(n => n.id === id);
    return item ? isNavItemActive(item, pathname, projectId) : false;
  };
  // Workspace "All Projects" entry: exact-match on /projects (see Sidebar).
  const allProjectsActive = pathname === routes.projects();

  return (
    <Modal
      open={open}
      onClose={onClose}
      label="Navigation menu"
      variant="left-panel"
      zIndex={60}
      className="flex w-[280px] flex-col bg-sidebar"
      style={{ paddingBottom: bottomNavHeight /* dynamic: measured nav height */ }}
    >
        <div className="flex items-center justify-between px-4 pt-5 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-[30px] w-[30px] items-center justify-center rounded-[9px] bg-linear-to-br from-[#FE8029] to-[#FF9F5A] shadow-[0_2px_8px_rgba(254,128,41,0.3)]">
              <div className="h-2.5 w-2.5 rounded-[3px] bg-white" />
            </div>
            <span className="text-base font-bold tracking-[-0.5px] text-white">Swifter Manager</span>
          </div>
          <button onClick={onClose} aria-label="Close navigation menu" className="cursor-pointer rounded-btn p-2 text-sidebar-muted">
            <Menu size={18} />
          </button>
        </div>

        {onSelectWorkspace && (
          <WorkspaceSelector
            workspaces={workspaces ?? []}
            selectedWorkspace={selectedWorkspace ?? (workspaces && workspaces.length > 0 ? workspaces[0] : null)}
            onSelect={(id) => {
              onSelectWorkspace(id);
              onClose();
            }}
          />
        )}

        <div className="px-3 pb-1.5">
          <Link
            href={routes.projects()}
            onClick={onClose}
            aria-current={allProjectsActive ? 'page' : undefined}
            className={cn(NAV_ROW, 'py-3 text-[14px]', allProjectsActive ? NAV_ROW_ACTIVE : NAV_ROW_IDLE)}
          >
            <LayoutGrid size={18} strokeWidth={1.8} /> All Projects
          </Link>
        </div>

        {project && (
          <div className="flex items-center gap-2 px-5 py-2 text-[11px] font-semibold tracking-[0.8px] text-sidebar-dim uppercase">
            <span className="h-2 w-2 shrink-0 rounded-[3px] bg-(--data-color)" style={{ '--data-color': project.color /* dynamic: data-driven color */ } as React.CSSProperties} />
            <span className="truncate">{project.name}</span>
          </div>
        )}

        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-1">
          {NAV.map(n => {
            const Icon = n.icon;
            const active = isActive(n.id);
            const disabled = n.requiresProject && !project;
            return (
              <Link
                key={n.id}
                href={n.href(projectId)}
                onClick={e => { if (disabled) { e.preventDefault(); } else { onClose(); } }}
                aria-disabled={disabled}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  NAV_ROW,
                  disabled ? 'cursor-not-allowed text-ink-faint opacity-50' : active ? NAV_ROW_ACTIVE : NAV_ROW_IDLE,
                )}
              >
                <Icon size={18} strokeWidth={1.8} /> {n.label}
                {n.id === 'mytasks' && pendingMyTasks > 0 && !active && (
                  <span className="ml-auto flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent-bright px-1 text-[10px] font-bold text-white">{pendingMyTasks}</span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-sidebar-divider px-4 pt-3 pb-4">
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
              <Link href={routes.settings()} onClick={onClose} title="Workspace Settings" className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-btn bg-sidebar-hover text-sidebar-muted transition-colors hover:text-white">
                <Settings size={16} strokeWidth={1.8} />
              </Link>
              <button
                onClick={toggle}
                title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-btn bg-sidebar-hover text-sidebar-muted transition-colors hover:text-white"
              >
                {isDark ? <Sun size={16} strokeWidth={1.8} /> : <Moon size={16} strokeWidth={1.8} />}
              </button>
              {onLogout && (
                <button
                  onClick={() => { onClose(); onLogout(); }}
                  title="Sign out"
                  className="flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-btn bg-sidebar-hover text-sidebar-dim transition-colors hover:text-white"
                >
                  <LogOut size={16} strokeWidth={1.8} />
                </button>
              )}
            </div>
          </div>
        </div>
    </Modal>
  );
}
