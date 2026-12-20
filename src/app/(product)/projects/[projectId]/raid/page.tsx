'use client';

import React from 'react';
import { useParams, notFound } from 'next/navigation';
import { RaidView } from '@/features/core/components/views';
import { useAppStore } from '@/features/core/store/useAppStore';
import { useProjectRaid } from '@/features/core/hooks/useProjectRaid';
import { getSingleParam } from '@/shared/utils/routeParams';

export default function ProjectRaidPage() {
  const params = useParams();
  const projectId = getSingleParam(params.projectId);
  const state = useAppStore();
  // Hydrate the store from the server on mount — RAID items persist in the
  // database via /api/projects/:id/raid (they used to live only in state and
  // were lost on every refresh).
  useProjectRaid(projectId ?? null);

  if (!projectId) {
    notFound();
  }

  const raidItems = state.raidByProject[projectId] ?? [];

  return (
    <RaidView
      items={raidItems}
      onAdd={(item) => state.addRaidItem(projectId, item)}
      onUpdate={(id, patch) => state.updateRaidItem(projectId, id, patch)}
      onRemove={(id) => state.removeRaidItem(projectId, id)}
    />
  );
}
