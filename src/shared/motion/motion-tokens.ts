/**
 * One set of timing and easing values for every animation in the app.
 *
 * CSS reads the same values from the `--motion-*` custom properties in
 * src/app/globals.css (the `animate-motion-*` utilities are built from them).
 * This module is for the few animations started from JavaScript, such as the
 * page fade, so they keep the same feel. motion-tokens.test.ts fails if the
 * two copies drift apart.
 *
 * Rules the values follow:
 *   - fast (120ms) for small feedback: hover, press, menus closing
 *   - base (200ms) for things appearing: menus, dialogs, page changes
 *   - slow (280ms) for large surfaces travelling across the screen: sheets
 *     and side panels
 *   - ease-out for anything entering (quick start, soft landing), ease-in for
 *     anything leaving (gets out of the way without a lingering tail)
 */
export const MOTION_DURATION_MS = {
  fast: 120,
  base: 200,
  slow: 280,
} as const;

export const MOTION_EASING = {
  out: 'cubic-bezier(0.22, 1, 0.36, 1)',
  in: 'cubic-bezier(0.55, 0, 1, 0.45)',
} as const;

/** The media query for people who asked their device for less motion. */
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** True when the device asks for reduced motion. Safe to call during SSR (returns false). */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia(REDUCED_MOTION_QUERY).matches;
}
