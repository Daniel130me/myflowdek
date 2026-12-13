'use client';

import React from 'react';
import { useViewport } from '../../hooks/useViewport';
import { cn } from '@/lib/utils';

/**
 * Page-level heading row. `right` slot renders on its own line on mobile.
 * `className` is merged onto the root row via `cn` (caller classes last).
 */
export function SectionHeader({ title, subtitle, right, className }: { title: string; subtitle?: string; right?: React.ReactNode; className?: string }) {
  const { isMobile } = useViewport();
  return (
    <div className={cn('flex min-w-0 max-w-full max-w-full flex-wrap gap-3', isMobile ? 'mb-3.5 items-start' : 'mb-4.5 items-end', className)}>
      <div className={cn('min-w-0', isMobile ? 'flex-none basis-full' : 'flex-[1_1_0%]')}>
        <h1 className={cn('m-0 break-words tracking-[-0.3px]', isMobile ? 'text-lg' : 'text-[21px]')}>{title}</h1>
        {subtitle && <div className={cn('mt-0.5 leading-snug text-muted-foreground', isMobile ? 'text-xs' : 'text-[13px]')}>{subtitle}</div>}
      </div>
      {right && (
        <div className={cn('flex min-w-0', isMobile ? 'flex-none basis-full flex-wrap justify-start' : 'flex-1 justify-end')}>
          {right}
        </div>
      )}
    </div>
  );
}
