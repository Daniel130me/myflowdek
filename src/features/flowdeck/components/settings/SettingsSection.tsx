'use client';

import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { useViewport } from '@/features/flowdeck/hooks/useViewport';
import { cn } from '@/lib/utils';

/** Card used for every block on the Settings page. */
export function SettingsSection({ title, icon: Icon, children, danger }: {
  title: string;
  icon: LucideIcon;
  children: React.ReactNode;
  danger?: boolean;
}) {
  const { isMobile } = useViewport();
  return (
    <section className={cn(
      'rounded-xl border bg-card',
      isMobile ? 'mb-3.5 p-4' : 'mb-5 p-6',
      danger ? 'border-[#FECACA]' : 'border-border',
    )}>
      <h2 className={cn('mb-4 flex items-center gap-2 text-base font-bold', danger ? 'text-red' : 'text-foreground')}>
        <Icon size={18} aria-hidden="true" className={danger ? 'text-red' : 'text-primary'} /> {title}
      </h2>
      {children}
    </section>
  );
}
