/**
 * Shared button class strings for the public marketing pages.
 *
 * The marketing pages are mostly Server Components; a central module keeps
 * every CTA visually identical without shipping a runtime component.
 * Colours come from the theme tokens in globals.css (public pages always
 * render light; see AppThemeProvider).
 */

export const PRIMARY_BUTTON =
  'group inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground no-underline shadow-[0_1px_2px_rgba(0,0,0,0.08),0_8px_24px_-8px_rgba(194,65,12,0.45)] transition-all hover:-translate-y-0.5 hover:shadow-[0_2px_4px_rgba(0,0,0,0.08),0_12px_32px_-8px_rgba(194,65,12,0.55)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:translate-y-0';

export const SECONDARY_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-6 py-3 text-sm font-semibold text-foreground no-underline shadow-sm transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

/** Quiet text-link style with an arrow, used next to big CTAs. */
export const GHOST_LINK =
  'inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground no-underline transition-colors hover:text-foreground';
