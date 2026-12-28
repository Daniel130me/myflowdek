'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { MOTION_DURATION_MS, MOTION_EASING, prefersReducedMotion } from './motion-tokens';

/**
 * Fades an element in again whenever `changeKey` changes (for example, the
 * page shown inside a layout's <main>), without remounting it.
 *
 * Why not a `key` on the wrapper or a template.tsx: both remount the page,
 * which throws away its state and replays its loading skeleton. This runs a
 * Web Animation on the existing element instead.
 *
 * Opacity only, on purpose: a transform on <main> would become the
 * containing block for its position: fixed children (menus, click-off
 * layers) for as long as the animation runs.
 *
 * The first render is skipped (the page's own loading state covers it), and
 * nothing runs when the device asks for reduced motion.
 */
export function useFadeOnChange(ref: RefObject<HTMLElement | null>, changeKey: string): void {
  const previousKey = useRef(changeKey);

  useEffect(() => {
    if (previousKey.current === changeKey) return;
    previousKey.current = changeKey;

    const element = ref.current;
    if (!element || typeof element.animate !== 'function' || prefersReducedMotion()) return;

    const animation = element.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: MOTION_DURATION_MS.base,
      easing: MOTION_EASING.out,
    });
    // A quick second navigation replaces this fade rather than stacking on it.
    return () => animation.cancel();
  }, [ref, changeKey]);
}
