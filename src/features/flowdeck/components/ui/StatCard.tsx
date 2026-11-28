'use client';

import React from 'react';
import { useViewport } from '../../hooks/useViewport';
import { cn } from '@/lib/utils';

/**
 * KPI stat card. Responsive sizing follows the component tree's existing
 * viewport hook (isMobile) rather than responsive utility variants, matching
 * the unified mobile breakpoint (md = 768px) used app-wide; tokens come from
 * globals.css utilities.
 *
 * `color` colors the icon. It is passed by callers as a hex from data-driven
 * palettes, so it uses the CSS-variable bridge rather than a class map.
 *
 * `className` lets callers extend or adjust the surface; merged via `cn` with
 * caller classes last (same API as Card).
 */
export function StatCard({ label, value, icon: Icon, color, className }: { label: string; value: string | number; icon: React.ElementType; color: string; className?: string }) {
  const { isMobile } = useViewport();
  return (
    <div className={cn('rounded-2xl border border-border bg-card shadow-card', isMobile ? 'px-3.5 py-3' : 'px-4 py-[18px]', className)}>
      <div className="flex items-center justify-between">
        <span className={cn('font-semibold text-muted-foreground', isMobile ? 'text-[11px]' : 'text-[12.5px]')}>{label}</span>
        <Icon size={isMobile ? 14 : 16} style={{ color /* dynamic: prop-driven color */ }} />
      </div>
      <div className={cn('mt-1 font-bold', isMobile ? 'text-[22px]' : 'text-[26px]')}>{value}</div>
    </div>
  );
}
