'use client';

import * as React from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';

import { cn } from '@/lib/utils';

/**
 * Thin wrapper over Radix Popover, the app's one popover primitive.
 *
 * Radix renders the content in a portal and flips or shifts it to stay inside
 * the viewport, so a popover opened near a screen edge never widens the page
 * or makes it scroll. It also closes on Escape and outside clicks and returns
 * focus to its trigger.
 */
export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;

/** Gap kept between a popover and the viewport edge, in px. */
const VIEWPORT_MARGIN_PX = 8;

export const PopoverContent = React.forwardRef<
  React.ComponentRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(function PopoverContent({ className, align = 'start', sideOffset = 6, ...props }, ref) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        ref={ref}
        align={align}
        sideOffset={sideOffset}
        collisionPadding={VIEWPORT_MARGIN_PX}
        className={cn(
          // Never wider or taller than the space Radix measured, so long
          // content scrolls inside the popover instead of off-screen.
          'z-50 max-h-(--radix-popover-content-available-height) max-w-(--radix-popover-content-available-width) overflow-auto',
          'rounded-btn border border-border bg-card p-2.5 text-foreground shadow-card-lg outline-none',
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
});
