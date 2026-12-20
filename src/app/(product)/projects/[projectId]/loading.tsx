import React from 'react';
import { RouteSkeleton } from '@/components/ui/route-skeleton';

/**
 * Navigation fallback for every project view. It renders the same skeleton
 * the project layout and the view use while loading, so the placeholder
 * does not change shape between loading phases.
 */
export default function Loading() {
  return <RouteSkeleton />;
}
