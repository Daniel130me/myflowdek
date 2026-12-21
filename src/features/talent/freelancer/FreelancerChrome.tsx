'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, Moon, Settings, Sun, Users } from 'lucide-react';
import { BrandMark } from '@/components/brand/BrandMark';
import { useThemeMode } from '@/features/core/hooks/useThemeMode';
import { useAuth } from '@/features/core/components/auth';
import { FREELANCER_EXTRA_NAV, FREELANCER_NAV, isNavItemActive, type NavItem } from '@/features/core/components/layout/navItems';
import { routes } from '@/shared/navigation/routes';
import { cn } from '@/lib/utils';
import { StartTeamWorkspace } from './StartTeamWorkspace';

/**
 * Navigation for freelancer accounts: the same entries on desktop (sidebar)
 * and phones (bottom bar), with no workspace, project or team controls,
 * because a freelancer has none until they choose to start a workspace.
 */

const NAV_ROW = 'relative flex w-full items-center gap-2.5 rounded-btn px-3 py-2.5 text-left text-[13.5px] font-medium transition-colors duration-150';
const NAV_ROW_ACTIVE = 'bg-sidebar-active-bg font-semibold text-white';
const NAV_ROW_IDLE = 'text-sidebar-muted hover:bg-sidebar-hover hover:text-white';

function SidebarLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const Icon = item.icon;
  const active = isNavItemActive(item, pathname);
  return (
    <Link href={item.href()} aria-current={active ? 'page' : undefined} className={cn(NAV_ROW, active ? NAV_ROW_ACTIVE : NAV_ROW_IDLE)}>
      {active && <span className="absolute right-3 h-1.5 w-1.5 rounded-full bg-sidebar-active-dot" />}
      <Icon size={16} strokeWidth={1.8} /> {item.label}
    </Link>
  );
}

/** Desktop rail for freelancers. */
export function FreelancerSidebar({ onLogout }: { onLogout?: () => void }) {
  const pathname = usePathname();
  const { isDark, toggle } = useThemeMode();
  const auth = useAuth();
  const myName = auth.user?.name ?? 'You';
  const ghost = 'flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-btn bg-sidebar-hover text-sidebar-muted transition-colors hover:text-white';

  return (
    <aside className="flex h-full min-h-0 w-[248px] shrink-0 flex-col overflow-y-auto bg-sidebar">
      <div className="flex items-center gap-2.5 px-5 pt-6 pb-5">
        <BrandMark size="md" />
        <span className="text-lg font-bold tracking-[-0.5px] text-white">Swifter Manager</span>
      </div>

      <nav aria-label="Freelancer" className="flex flex-col gap-0.5 px-3 py-1">
        {[...FREELANCER_NAV, ...FREELANCER_EXTRA_NAV].map((item) => <SidebarLink key={item.id} item={item} pathname={pathname} />)}
      </nav>

      <div className="flex-1" />

      <div className="px-3 pb-3">
        <StartTeamWorkspace
          renderTrigger={(open) => (
            <button type="button" onClick={open} className={cn(NAV_ROW, NAV_ROW_IDLE, 'cursor-pointer border border-sidebar-divider')}>
              <Users size={16} strokeWidth={1.8} /> Start a team workspace
            </button>
          )}
        />
      </div>

      <div className="border-t border-sidebar-divider px-4 pt-4 pb-5">
        <div className="flex items-center gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold text-white">{myName}</div>
            <div className="truncate text-[11.5px] text-sidebar-dim">Freelancer</div>
          </div>
          <Link href={routes.settings()} title="Account settings" aria-label="Account settings" className={ghost}><Settings size={16} strokeWidth={1.8} /></Link>
          <button type="button" onClick={toggle} title={isDark ? 'Switch to light mode' : 'Switch to dark mode'} aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'} className={ghost}>
            {isDark ? <Sun size={16} strokeWidth={1.8} /> : <Moon size={16} strokeWidth={1.8} />}
          </button>
          {onLogout && (
            <button type="button" onClick={onLogout} title="Sign out" aria-label="Sign out" className={ghost}><LogOut size={16} strokeWidth={1.8} /></button>
          )}
        </div>
      </div>
    </aside>
  );
}

/** Phone bottom bar for freelancers: all five freelancer sections, no "More". */
export function FreelancerBottomNav() {
  const pathname = usePathname();
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 grid h-[calc(64px+env(safe-area-inset-bottom,0px))] grid-cols-5 items-stretch border-t border-border bg-card px-1 pb-[env(safe-area-inset-bottom,0px)] text-card-foreground shadow-[0_-1px_3px_rgba(0,0,0,0.04)]"
      aria-label="Primary"
    >
      {FREELANCER_NAV.map((item) => {
        const Icon = item.icon;
        const active = isNavItemActive(item, pathname);
        return (
          <Link
            key={item.id}
            href={item.href()}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5',
              active ? 'bg-accent' : 'hover:bg-muted',
            )}
          >
            {active && <span className="absolute top-0 left-1/2 h-[3px] w-5 -translate-x-1/2 rounded-b-[3px] bg-primary" />}
            <Icon size={20} strokeWidth={active ? 2.4 : 2} className={active ? 'text-primary' : 'text-foreground'} />
            <span className={cn('text-center text-[11.5px] leading-tight', active ? 'font-bold text-primary' : 'font-semibold text-foreground')}>
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
