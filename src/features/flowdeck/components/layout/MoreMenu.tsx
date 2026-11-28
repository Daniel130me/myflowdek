'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MORE_NAV, isNavItemActive } from './navItems';
import type { Project } from '@/features/flowdeck/model';
import { cn } from '@/lib/utils';

const BOTTOM_NAV_HEIGHT = 64;

/**
 * Mobile overflow sheet (opened from the bottom bar's "More" button).
 *
 * Real `<Link>` entries; active state derives from the pathname. The overlay
 * closes itself on navigation (`onClose`) and on backdrop click.
 */
export function MoreMenu({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const pathname = usePathname();
  const projectId = project?.id;

  return (
    <>
      <div onClick={onClose} className="fixed inset-0 z-55 bg-black/50 backdrop-blur-[4px]" />
      <div
        style={{
          /* dynamic: sits flush on top of the bottom nav, which grows by the home-indicator
             inset via env(safe-area-inset-bottom) — without this the menu overlaps
             the nav on notched phones (audit Table 6.1, shell height row). */
          bottom: `calc(${BOTTOM_NAV_HEIGHT}px + env(safe-area-inset-bottom, 0px))`,
        }}
        className="fixed right-3 z-56 mb-1 w-[200px] rounded-2xl border border-border bg-card p-2 shadow-[0_10px_25px_rgba(0,0,0,0.12)]"
      >
        {MORE_NAV.map(item => {
          const Icon = item.icon;
          const active = isNavItemActive(item, pathname, projectId);
          const disabled = item.requiresProject && !project;
          return (
            <Link
              key={item.id}
              href={item.href(projectId)}
              onClick={e => { if (disabled) e.preventDefault(); else onClose(); }}
              aria-disabled={disabled}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm',
                disabled ? 'cursor-not-allowed text-ink-faint opacity-50' : 'cursor-pointer',
                active ? 'bg-accent font-semibold text-accent-bright' : 'font-medium text-foreground',
              )}
            >
              <Icon size={18} strokeWidth={1.8} />{item.label}
            </Link>
          );
        })}
      </div>
    </>
  );
}
