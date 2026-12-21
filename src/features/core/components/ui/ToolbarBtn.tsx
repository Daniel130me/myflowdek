'use client';

import React from 'react';
import { useViewport } from '../../hooks/useViewport';
import { cn } from '@/lib/utils';

type ToolbarBtnProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  icon: React.ElementType;
  label?: string;
  active?: boolean;
  compact?: boolean;
};

/**
 * Toolbar button.
 *
 * Variants (active vs idle) are conditional utility strings instead of
 * inline-style ternaries; `cn` keeps the base list readable. It forwards its
 * ref and any extra button props so it can act as a popover trigger
 * (`<PopoverTrigger asChild>`).
 */
export const ToolbarBtn = React.forwardRef<HTMLButtonElement, ToolbarBtnProps>(function ToolbarBtn(
  { icon: Icon, label, active, title, compact, className, type = 'button', ...buttonProps },
  ref,
) {
  const { isMobile } = useViewport();
  const stateClasses = active
    ? 'border-foreground bg-foreground text-background'
    : 'border-border bg-muted text-foreground';

  if (compact && isMobile) {
    return (
      <button
        ref={ref}
        type={type}
        title={title || label}
        aria-label={label || title}
        aria-pressed={active}
        className={cn('flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-btn border', stateClasses, className)}
        {...buttonProps}
      >
        <Icon size={16} />
      </button>
    );
  }

  return (
    <button
      ref={ref}
      type={type}
      title={title || label}
      aria-pressed={active}
      className={cn(
        'flex cursor-pointer items-center gap-1.5 rounded-btn border font-semibold',
        isMobile ? 'min-h-9 px-3 py-2 text-[13px]' : 'px-2.5 py-1.5 text-xs',
        stateClasses,
        className,
      )}
      {...buttonProps}
    >
      <Icon size={14} />
      {label}
    </button>
  );
});
