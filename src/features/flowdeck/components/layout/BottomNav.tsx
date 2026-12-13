'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BOTTOM_NAV, MORE_NAV, MORE_ICON, isNavItemActive } from './navItems';
import type { Project } from '@/features/flowdeck/model';
import { cn } from '@/lib/utils';


/**
 * Mobile bottom navigation bar.
 *
 * Renders four real `<Link>` entries plus a "More" button that toggles the
 * overflow sheet (`onOpenMore`) — the former `'_more'` magic-string view id
 * is gone. Active state derives from the pathname; project-scoped entries
 * need an open project, so their links are disabled without one (audit H-12).
 */
export function BottomNav({ project, onOpenMore }: { project: Project | null; onOpenMore: () => void }) {
  const pathname = usePathname();
  const projectId = project?.id;
  const moreActive = MORE_NAV.some(item=>!(item.requiresProject&&!project)&&isNavItemActive(item,pathname,projectId));

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 grid h-[calc(64px+env(safe-area-inset-bottom,0px))] grid-cols-5 items-stretch border-t border-border bg-card px-1 pb-[env(safe-area-inset-bottom,0px)] text-card-foreground shadow-[0_-1px_3px_rgba(0,0,0,0.04)]"
      aria-label="Primary"
    >
      {BOTTOM_NAV.map(item => {
        const Icon = item.icon;
        const disabled = item.requiresProject && !project;
        const active = !disabled && isNavItemActive(item, pathname, projectId);
        return (
          <Link
            key={item.id}
            href={item.href(projectId)}
            onClick={e => { if (disabled) e.preventDefault(); }}
            aria-disabled={disabled}
            tabIndex={disabled ? -1 : undefined}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative flex min-h-12 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5',
              disabled ? 'cursor-not-allowed' : active ? 'bg-accent' : 'hover:bg-muted',
            )}
          >
            {active && <span className="absolute top-0 left-1/2 h-[3px] w-5 -translate-x-1/2 rounded-b-[3px] bg-primary" />}
            <Icon size={20} strokeWidth={active ? 2.4 : 2} className={disabled ? 'text-muted-foreground' : active ? 'text-primary' : 'text-foreground'} />
            <span className={cn('text-[11.5px] leading-tight text-center', disabled ? 'text-muted-foreground' : active ? 'font-bold text-primary' : 'font-semibold text-foreground')}>
              {item.label}
            </span>
          </Link>
        );
      })}

      <button
        onClick={e => { e.stopPropagation(); onOpenMore(); }}
        aria-label="More navigation"
        aria-current={moreActive ? 'page' : undefined}
        className={cn('relative flex min-h-12 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5',moreActive?'bg-accent text-primary':'text-foreground hover:bg-muted')}
      >
        <MORE_ICON size={20} strokeWidth={2} />
        <span className="text-[11.5px] leading-tight font-semibold">More</span>
      </button>
    </nav>
  );
}
