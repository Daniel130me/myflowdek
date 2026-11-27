'use client';

import React from 'react';
import { Flag } from 'lucide-react';
import { PRIORITY_META } from '@/features/flowdeck/model';
import { PRIORITY_TEXT_CLASSES } from '@/features/flowdeck/model/palette';
import { cn } from '@/lib/utils';

/**
 * Priority flag. The flag icon is filled with the priority color via
 * `fill-current` + the static text-color class from `PRIORITY_TEXT_CLASSES`,
 * so icon and label share one color source.
 */
export function PriorityFlag({ priority, className }: { priority: string; className?: string }) {
  const m = PRIORITY_META[priority];
  if (!m) return null;
  const textClass = PRIORITY_TEXT_CLASSES[priority as keyof typeof PRIORITY_TEXT_CLASSES];
  if (!textClass) return null;
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-semibold', textClass, className)}>
      <Flag size={12} className="fill-current" strokeWidth={0} /> {m.label}
    </span>
  );
}
