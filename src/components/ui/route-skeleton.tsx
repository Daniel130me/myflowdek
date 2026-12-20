'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { ProjectListSkeleton, ProjectOverviewSkeleton, TableSkeleton } from '@/components/ui/skeleton';
import { routeSkeletonKind, type RouteSkeletonKind } from '@/shared/navigation/route-skeleton-kind';

const SKELETON_BY_KIND: Record<RouteSkeletonKind, () => React.ReactElement> = {
  'project-list': () => <ProjectListSkeleton />,
  'project-overview': () => <ProjectOverviewSkeleton />,
  table: () => <TableSkeleton />,
};

/**
 * The single source of truth for "what does this page look like while it
 * loads". The app shell, route `loading.tsx` files, the project layout and
 * the pages themselves all render the same skeleton for a given URL, so a
 * page that passes through several loading phases (session -> project ->
 * tasks) shows ONE continuous placeholder instead of several different ones
 * in a row.
 */
export function skeletonForPath(pathname: string | null): React.ReactElement {
  return SKELETON_BY_KIND[routeSkeletonKind(pathname)]();
}

/** Loading placeholder for the current URL (see skeletonForPath). */
export function RouteSkeleton() {
  return skeletonForPath(usePathname());
}
