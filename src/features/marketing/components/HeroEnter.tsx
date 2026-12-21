import React from 'react';
import { cn } from '@/lib/utils';

/**
 * Entrance animation for above-the-fold hero content.
 *
 * Done in CSS (tw-animate-css) rather than with the scroll-reveal
 * components: those start hidden in the server HTML and only appear once
 * JavaScript has loaded, so on a slow phone connection the headline and
 * sign-up button stayed invisible for seconds. CSS animations play on the
 * first paint, and are switched off for people who prefer reduced motion.
 */

/** Delay per step, so siblings enter one after another. Literal class names keep Tailwind able to find them. */
const STEP_DELAY_CLASSES = ['delay-0', 'delay-75', 'delay-150', 'delay-200', 'delay-300', 'delay-500'] as const;

export function HeroEnter({ step = 0, className, children }: {
  /** Position in the hero, 0 first. */
  step?: number;
  className?: string;
  children: React.ReactNode;
}) {
  const delay = STEP_DELAY_CLASSES[Math.min(Math.max(step, 0), STEP_DELAY_CLASSES.length - 1)];
  return (
    <div className={cn('animate-in fade-in slide-in-from-bottom-4 duration-700 fill-mode-both motion-reduce:animate-none', delay, className)}>
      {children}
    </div>
  );
}
