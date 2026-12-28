'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MORE_NAV, isNavItemActive } from './navItems';
import type { Project } from '@/features/core/model';
import { X } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { cn } from '@/lib/utils';


/**
 * Mobile overflow sheet (opened from the bottom bar's "More" button).
 *
 * Real `<Link>` entries; active state derives from the pathname. The overlay
 * closes itself on navigation (`onClose`) and on backdrop click.
 */
export function MoreMenu({ open, project, onClose }: { open: boolean; project: Project | null; onClose: () => void }) {
  const pathname = usePathname();
  const projectId = project?.id;

  return (
    <Modal open={open} onClose={onClose} label="More navigation" variant="bottom-sheet" zIndex={60} className="max-h-[85dvh] px-3 pt-2 pb-[calc(16px+env(safe-area-inset-bottom,0px))] text-card-foreground">
      <div className="sticky top-0 z-10 mb-2 flex items-center justify-between bg-card px-2 py-2"><h2 className="text-base font-bold">More navigation</h2><button type="button" onClick={onClose} aria-label="Close navigation" className="flex size-11 items-center justify-center rounded-lg text-foreground"><X size={20}/></button></div>
      <div className="grid grid-cols-1 gap-1 min-[400px]:grid-cols-2">
        {MORE_NAV.map(item => {
          const Icon = item.icon;
          const disabled = item.requiresProject && !project;
          const active = !disabled && isNavItemActive(item, pathname, projectId);
          return (
            <Link
              key={item.id}
              href={item.href(projectId)}
              onClick={e => { if (disabled) e.preventDefault(); else onClose(); }}
              aria-disabled={disabled}
              tabIndex={disabled ? -1 : undefined}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm',
                disabled ? 'cursor-not-allowed text-muted-foreground' : active ? 'bg-accent font-bold text-primary' : 'cursor-pointer font-medium text-foreground hover:bg-muted',
              )}
            >
              <Icon size={20} strokeWidth={2} className="shrink-0" />{item.label}
            </Link>
          );
        })}
      </div>
    </Modal>
  );
}
