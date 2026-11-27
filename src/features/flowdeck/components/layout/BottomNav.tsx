'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BOTTOM_NAV, MORE_ICON, isNavItemActive } from './navItems';
import type { Project } from '@/features/flowdeck/model';
import { cn } from '@/lib/utils';

const BOTTOM_NAV_HEIGHT = 64;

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

  return (
    <nav
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-center justify-around border-t border-border bg-card shadow-[0_-1px_3px_rgba(0,0,0,0.04)]"
      aria-label="Primary"
    >
      {BOTTOM_NAV.map(item => {
        const Icon = item.icon;
        const active = isNavItemActive(item, pathname, projectId);
        const disabled = item.requiresProject && !project;
        return (
          <Link
            key={item.id}
            href={item.href(projectId)}
            onClick={e => { if (disabled) e.preventDefault(); }}
            aria-disabled={disabled}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative flex min-h-12 min-w-[52px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-1.5',
              disabled && 'opacity-40',
            )}
          >
            {active && <span className="absolute top-0 left-1/2 h-[3px] w-5 -translate-x-1/2 rounded-b-[3px] bg-primary" />}
            <Icon size={20} strokeWidth={active ? 2 : 1.5} className={active ? 'text-primary' : 'text-muted-foreground'} />
            <span className={cn('text-[11.5px] leading-none', active ? 'font-bold text-primary' : 'font-medium text-muted-foreground')}>
              {item.label}
            </span>
          </Link>
        );
      })}

      <button
        onClick={e => { e.stopPropagation(); onOpenMore(); }}
        className="relative flex min-h-12 min-w-[52px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-1.5"
      >
        <MORE_ICON size={20} strokeWidth={1.5} className="text-muted-foreground" />
        <span className="text-[11.5px] leading-none font-medium text-muted-foreground">More</span>
      </button>
    </nav>
  );
}
