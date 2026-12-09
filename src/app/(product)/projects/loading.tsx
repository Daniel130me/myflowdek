import React from 'react';
import { ProjectListSkeleton } from '@/components/ui/skeleton';

/** Route-specific fallback that matches the projects portfolio page. */
export default function Loading() {
  return <ProjectListSkeleton />;
}
