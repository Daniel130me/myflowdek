import { routes } from './routes';

/**
 * Pages anyone can open without signing in: the marketing site, the legal
 * pages and the sign-in / sign-up / password / invitation screens.
 *
 * These always render in the light theme (see AppThemeProvider). Dark mode
 * is a setting inside the app, so a visitor's saved or system preference
 * must not change how the public site looks.
 *
 * Onboarding is deliberately NOT listed: it runs after sign-up and lets the
 * person pick their theme, so it follows the app theme.
 */

/** Pages matched exactly (query string and trailing slash ignored). */
const EXACT_PUBLIC_PATHS: ReadonlySet<string> = new Set([
  routes.home(),
  routes.features(),
  routes.pricing(),
  routes.security(),
  routes.freelancers(),
  routes.contact(),
  routes.login(),
  routes.forgotPassword(),
  routes.resetPassword(),
  routes.verifyEmail(),
  routes.confirmEmailChange(),
  routes.unsubscribe(),
]);

/** Sections whose every sub-page is public. */
const PUBLIC_PATH_PREFIXES: ReadonlyArray<string> = [routes.legal(), routes.invitations(), routes.help()];

function normalise(pathname: string): string {
  const path = pathname.split(/[?#]/, 1)[0];
  // "/pricing/" and "/pricing" are the same page; "/" stays "/".
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

export function isPublicPage(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const path = normalise(pathname);
  if (EXACT_PUBLIC_PATHS.has(path)) return true;
  return PUBLIC_PATH_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}
