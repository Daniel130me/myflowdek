/**
 * Ctrl/Cmd+K belongs to the command palette alone. Two listeners on the same
 * shortcut used to open the palette AND the global search on top of each
 * other. The deeper server-side search (comments, people, files) is now
 * opened from a palette entry instead, through this one window event.
 *
 * NON-STANDARD: a DOM CustomEvent is used because the palette renders as an
 * intercepted route (@modal) while GlobalSearch lives inside the TopBar; the
 * two share no React parent short of the product layout. The event name is
 * kept here so the sender and the listener cannot drift apart.
 */
export const OPEN_GLOBAL_SEARCH_EVENT = 'swifter-manager:open-global-search';

/** Ask the TopBar to open the global search overlay. */
export function requestGlobalSearch(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_GLOBAL_SEARCH_EVENT));
}
