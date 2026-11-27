'use client';

import React from 'react';
import { STATUS_META } from '@/features/flowdeck/model';
import { STATUS_PILL_CLASSES } from '@/features/flowdeck/model/palette';
import { cn } from '@/lib/utils';

/**
 * Task status pill. Colors come from the static `STATUS_PILL_CLASSES` map —
 * closed enum → constant class string — with light/dark pairs defined once
 * in globals.css (`--status-*` variables).
 */
export function StatusPill({ status, className }: { status: string; className?: string }) {
  const m = STATUS_META[status];
  if (!m) return null;
  const pillClasses = STATUS_PILL_CLASSES[status as keyof typeof STATUS_PILL_CLASSES];
  if (!pillClasses) return null;
  return (
    <span className={cn('rounded-full whitespace-nowrap px-2.5 py-1 text-xs font-semibold', pillClasses, className)}>
      {m.label}
    </span>
  );
}
