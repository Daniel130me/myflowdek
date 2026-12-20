import { Suspense } from 'react';
import type { Metadata } from 'next';

import { TalentOpportunitiesDirectory } from '@/features/talent/TalentOpportunitiesDirectory';

export const metadata: Metadata = {
  title: 'Task Opportunities | Swifter Manager Talent Network',
  description: 'Browse and apply for open task opportunities posted by Swifter Manager project teams.',
};

import { TableSkeleton } from '@/components/ui/skeleton';

export default function OpportunitiesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen p-8">
          <TableSkeleton />
        </div>
      }
    >
      <TalentOpportunitiesDirectory />
    </Suspense>
  );
}
