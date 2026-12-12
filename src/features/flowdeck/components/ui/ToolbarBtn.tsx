'use client';

import React from 'react';
import { useViewport } from '../../hooks/useViewport';
import { cn } from '@/lib/utils';

/**
 * Toolbar button.
 *
 * Variants (active vs idle) are conditional utility strings instead of
 * inline-style ternaries; `cn` keeps the base list readable.
 */
export function ToolbarBtn({ icon: Icon, label, onClick, active, title, compact }: { icon: React.ElementType; label?: string; onClick?: () => void; active?: boolean; title?: string; compact?: boolean }) {
  const { isMobile } = useViewport();

  if (compact && isMobile) {
    return (
      <button
        onClick={onClick}
        title={title || label}
        aria-pressed={active}
        className={cn(
          'flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-btn border',
          active
            ? 'border-foreground bg-foreground text-background'
            : 'border-border bg-muted text-foreground',
        )}
      >
        <Icon size={16} />
      </button>
    );
  }

  return (
    <button
      onClick={onClick}
      title={title || label}
      aria-pressed={active}
      className={cn(
        'flex cursor-pointer items-center gap-1.5 rounded-btn border font-semibold',
        isMobile ? 'min-h-9 px-3 py-2 text-[13px]' : 'px-2.5 py-1.5 text-xs',
        active
          ? 'border-foreground bg-foreground text-background'
          : 'border-border bg-muted text-foreground',
      )}
    >
      <Icon size={14} />
      {label}
    </button>
  );
}
