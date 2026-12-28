'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { ThemeProvider } from 'next-themes';
import { isPublicPage } from '@/shared/navigation/public-pages';

/** localStorage key that holds the person's theme choice inside the app. */
const THEME_STORAGE_KEY = 'swifter-manager-theme';

/**
 * Theme for the whole site.
 *
 * Public pages (marketing, legal, sign-in) are always light: `forcedTheme`
 * overrides the saved or system theme there without changing the saved
 * choice, so the app switches back to the person's theme after sign-in.
 *
 * Inside the app, light is the default for anyone who hasn't chosen a theme
 * (it used to follow the device). A saved choice, dark or "match my device",
 * is kept: next-themes only uses the default when nothing is stored.
 *
 * The provider has to live at the root: next-themes ignores a nested
 * provider, and its no-flash script must render with the right forced
 * theme on the server. usePathname works during server rendering, so the
 * first paint of a public page is already light.
 */
export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const forcedTheme = isPublicPage(usePathname()) ? 'light' : undefined;

  return (
    <ThemeProvider
      attribute="class"
      storageKey={THEME_STORAGE_KEY}
      defaultTheme="light"
      enableSystem
      forcedTheme={forcedTheme}
      disableTransitionOnChange
    >
      {children}
    </ThemeProvider>
  );
}
