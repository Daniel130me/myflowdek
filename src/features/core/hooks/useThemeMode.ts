'use client';

import { useCallback } from 'react';
import { useTheme as useNextTheme } from 'next-themes';

/**
 * Theme-mode access for the app's light/dark toggle controls.
 *
 * The actual theming engine is `next-themes`: it owns the `.dark` class on
 * <html>, persists the choice under the same `swifter-manager-theme` localStorage
 * key the legacy JS-token provider used (so existing users keep their
 * preference), and injects a no-flash script so dark mode renders before
 * hydration.
 *
 * Components must NOT read colors from this hook — styling tokens live in
 * `src/app/globals.css` and are consumed via Tailwind utilities, whose `dark:`
 * variants react to the `.dark` class without a React re-render. This hook
 * exists only for the small surface that needs to *know* the mode (toggle
 * icons, theme pickers).
 */
export function useThemeMode(): { isDark: boolean; toggle: () => void } {
  const { resolvedTheme, setTheme } = useNextTheme();

  const toggle = useCallback(() => {
    // `resolvedTheme` is undefined before hydration on the server render;
    // defaulting to light matches the pre-migration behavior.
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme, setTheme]);

  return { isDark: resolvedTheme === 'dark', toggle };
}
