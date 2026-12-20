'use client';

/**
 * Shared class strings for recurring form/popover idioms.
 *
 * These were previously shared inline-style objects (`React.CSSProperties`);
 * they are now static Tailwind class strings so Tailwind's scanner can see
 * and purge them, and so they compose with component-local utilities via
 * `cn()`.
 *
 * `selectClasses` targets native <select>/<input> elements: focus-visible
 * styling that used to be impossible with inline styles now works.
 */

export const selectClasses =
  'w-full min-h-11 rounded-btn border border-border bg-muted px-3 py-2.5 text-sm text-foreground ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

export const popoverRowClasses =
  'flex w-full min-h-10 cursor-pointer items-center gap-2 rounded-btn px-2.5 py-[9px] text-left text-[13px]';
