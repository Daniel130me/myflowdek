'use client';

import React from 'react';
import { useParams, notFound } from 'next/navigation';
import { ReportsView } from '@/features/flowdeck/components/views';
import { useFlowDeck } from '@/features/flowdeck/store/useFlowDeck';
import { useProjectTasks } from '@/features/flowdeck/hooks/useProjectTasks';
import { TaskLoadError } from '@/components/ui/task-load-error';
import { getSingleParam } from '@/shared/utils/routeParams';

export default function ProjectReportsPage() {
  const params = useParams();
  const projectId = getSingleParam(params.projectId);
  const state = useFlowDeck();

  // Reports read the project's tasks, so they must be fetched here too:
  // opening this page directly (or refreshing it) used to show empty charts
  // because nothing had loaded the tasks into the store yet.
  const { loading, error, refetch } = useProjectTasks(projectId || null);

  if (!projectId) {
    notFound();
  }

  if (error) return <TaskLoadError onRetry={() => void refetch()} />;
  if (loading) return <p role="status" className="p-6 text-sm text-muted-foreground">Loading reports…</p>;

  const tasks = state.tasksByProject[projectId] ?? [];

  // projectId lets the view load members for the "completion by owner" chart.
  return <ReportsView tasks={tasks} projectId={projectId} />;
}
