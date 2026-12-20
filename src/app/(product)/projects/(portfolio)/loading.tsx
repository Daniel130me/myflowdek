import React from 'react';
import { ProjectListSkeleton } from '@/components/ui/skeleton';

/**
 * Fallback for the portfolio list only. It lives in the (portfolio) route
 * group so it no longer wraps project pages, which used to flash this
 * list-shaped skeleton before their own skeleton.
 */
export default function Loading() {
  return <ProjectListSkeleton />;
}
