'use client';

import React from 'react';
import { cn } from '@/lib/utils';

/**
 * Base surface card. Static styling lives entirely in Tailwind utilities
 * backed by the globals.css tokens (bg-card, border-border, shadow-card).
 *
 * `className` lets callers extend or adjust the surface without inline
 * styles; `cn` resolves conflicts (e.g. a caller passing `bg-card` override)
 * deterministically.
 */
export function Card({ title, children, className }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-2xl border border-border bg-card p-[18px] shadow-card', className)}>
      {title && <div className="mb-3.5 text-sm font-bold">{title}</div>}
      {children}
    </div>
  );
}
