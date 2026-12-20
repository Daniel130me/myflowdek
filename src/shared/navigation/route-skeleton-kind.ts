/**
 * Which loading placeholder a URL should show.
 *
 * Kept free of React so the routing rules can be unit-tested; the mapping
 * from kind to component lives in `@/components/ui/route-skeleton`.
 */
export type RouteSkeletonKind = 'project-list' | 'project-overview' | 'table';

/**
 * Pages that render the project portfolio: the list itself and the
 * "new project" route, which shows the list behind its modal.
 */
const PROJECT_LIST_PATH = /^\/projects(\/new)?\/?$/;

/** /projects/:id or /projects/:id/overview — the project dashboard. */
const PROJECT_OVERVIEW_PATH = /^\/projects\/[^/]+(\/overview)?\/?$/;

export function routeSkeletonKind(pathname: string | null | undefined): RouteSkeletonKind {
  // Ignore any query string or hash so `/projects?view=grid` still matches.
  const path = (pathname ?? '').split(/[?#]/, 1)[0];
  if (PROJECT_LIST_PATH.test(path)) return 'project-list';
  if (PROJECT_OVERVIEW_PATH.test(path)) return 'project-overview';
  return 'table';
}
