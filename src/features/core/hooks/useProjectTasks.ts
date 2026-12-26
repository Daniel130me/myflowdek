'use client';

import { useEffect } from 'react';
import { useTasks } from './useTasks';
import { useAppStore } from '@/features/core/store/useAppStore';

/**
 * Hook that fetches tasks for a project from the API and syncs them into
 * the shared store so all existing task views + mutations work with real
 * data without rewiring every handler.
 *
 * Stale-while-revalidate: once this project's tasks are in the store (from
 * an earlier visit in this session, or from optimistic edits), `loading`
 * stays false while the fresh copy is fetched in the background. Switching
 * between Board, Sheet and Dashboard used to blank the page with a skeleton
 * for every visit, even though the tasks were already on screen a moment
 * before. The store is in-memory only, so the cache never outlives the tab
 * or crosses accounts.
 *
 * Returns the fetched tasks as well as syncing them into the shared store.
 * Direct task routes use the returned list immediately, avoiding the extra
 * render required for the store-sync effect to complete.
 */
export function useProjectTasks(projectId: string | null) {
  const { tasks, loading, error, refetch } = useTasks(projectId);
  const { syncProjectTasks, tasksByProject } = useAppStore();
  const hasCachedTasks = projectId !== null && Object.prototype.hasOwnProperty.call(tasksByProject, projectId);

  // Sync API tasks into the store whenever they change.
  useEffect(() => {
    if (projectId && !loading && !error && tasks.every(t => t.projectId === projectId)) {
      syncProjectTasks(projectId, tasks);
    }
  }, [projectId, tasks, loading, error, syncProjectTasks]);

  return {
    tasks,
    // Only the first load of a project blocks the page.
    loading: loading && !hasCachedTasks,
    // A failed background refresh keeps the cached tasks on screen instead
    // of replacing them with an error page; the next visit retries.
    error: hasCachedTasks ? null : error,
    /**
     * True while ANY fetch is in flight, cached or not. Use it before
     * concluding something is missing (e.g. a task deep link): a task made
     * by a teammate may not be in the cached list yet.
     */
    isFetching: loading,
    rawError: error,
    refetch,
  };
}
