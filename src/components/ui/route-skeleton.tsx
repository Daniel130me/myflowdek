'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { ProjectListSkeleton, ProjectOverviewSkeleton, TableSkeleton } from '@/components/ui/skeleton';

/** /projects (the portfolio list) — no trailing segment. */
const PROJECT_LIST_PATH = /^\/projects\/?$/;
/** /projects/:id or /projects/:id/overview — the project dashboard. */
const PROJECT_OVERVIEW_PATH = /^\/projects\/[^/]+(\/overview)?\/?$/;

/**
 * The single source of truth for "what does this page look like while it
 * loads". The app shell, route `loading.tsx` files, the project layout and
 * the pages themselves all render the same skeleton for a given URL, so a
 * page that passes through several loading phases (session -> project ->
 * tasks) shows ONE continuous placeholder instead of several different ones
 * in a row.
 */
export function skeletonForPath(pathname: string | null): React.ReactNode {
  const path = pathname ?? '';
  if (PROJECT_LIST_PATH.test(path)) return <ProjectListSkeleton />;
  if (PROJECT_OVERVIEW_PATH.test(path)) return <ProjectOverviewSkeleton />;
  return <TableSkeleton />;
}

/** Loading placeholder for the current URL (see skeletonForPath). */
export function RouteSkeleton() {
  return <>{skeletonForPath(usePathname())}</>;
}
