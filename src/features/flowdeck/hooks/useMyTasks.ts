'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import type { Task, TaskStatus, TaskPriority, Tag } from '@/features/flowdeck/model';
import { apiUpdateTask } from '@/lib/api-client';
import { toDateInputValue } from '@/shared/utils/date-only';
import { invalidateMyTasksBadge } from './useMyTasksBadge';

/**
 * Shape returned by GET /api/tasks/my.
 *
 * The endpoint joins each task with its project, so we get a flat list of
 * tasks carrying an embedded `{ id, name, color }` project summary — no
 * second fetch needed for the My Tasks view.
 */
interface ApiMyTask {
  id: string;
  project: { id: string; name: string; color: string; members?: { role: string }[] };
  tags?: { tag: Tag }[];
  assigneeId: string | null;
  name: string;
  description: string | null;
  status: string;
  priority: string;
  startDate: string | null;
  dueDate: string | null;
  duration: number;
  progress: number;
  isMilestone: boolean;
  /** Sheet formatting fields (audit H-04) — hydrated since the fix. */
  bold?: boolean;
  color?: string | null;
  level?: number;
  completedAt: string | null;
  parentId: string | null;
  sectionId: string | null;
  createdAt?: string;
}

/** Frontend Task + project metadata for the My Tasks view. */
export interface MyTaskItem extends Task {
  /** Project id, denormalised for convenience (matches Task.projectId). */
  projectId: string;
  /** Embedded project info so the view can render the project label. */
  project: { id: string; name: string; color: string };
  completedAt?: string | null;
  tagDetails?: Tag[];
  canEdit?: boolean;
}

export type MyTaskPatch = { status?: TaskStatus; priority?: TaskPriority; dueDate?: string | null; name?: string };

function mapMyTask(api: ApiMyTask): MyTaskItem {
  return {
    id: api.id,
    projectId: api.project.id,
    name: api.name,
    description: api.description ?? undefined,
    status: api.status as TaskStatus,
    assignee: api.assigneeId ?? '',
    start: toDateInputValue(api.startDate),
    duration: api.duration,
    dueDate: api.dueDate ? toDateInputValue(api.dueDate) : undefined,
    progress: api.progress,
    priority: api.priority as TaskPriority,
    deps: [],
    parentId: api.parentId ?? null,
    milestone: api.isMilestone,
    bold: api.bold ?? false,
    color: api.color ?? null,
    level: api.level ?? 0,
    sectionId: api.sectionId ?? null,
    createdAt: api.createdAt ?? undefined,
    project: { id: api.project.id, name: api.project.name, color: api.project.color },
    tags: (api.tags ?? []).map(t => t.tag.id),
    tagDetails: (api.tags ?? []).map(t => t.tag),
    canEdit: ['OWNER', 'ADMIN', 'MEMBER'].includes(api.project.members?.[0]?.role ?? ''),
    completedAt: api.completedAt,
  };
}

/**
 * Hook that fetches all tasks assigned to the current user across all
 * accessible projects.
 *
 * Replaces the old pattern of reading from `state.tasksByProject` with
 * `CURRENT_USER_ID` — the server now resolves the current user from the
 * session and returns a single canonical list.
 *
 * The hook also exposes a `toggleComplete(taskId)` helper that performs an
 * optimistic local update + `PATCH /api/tasks/:id` and refetches on
 * failure. This keeps the My Tasks view self-contained: it doesn't need
 * to mutate the shared project-scoped store just to flip a checkbox.
 *
 * @param status Optional status filter (?status=backlog|in_progress|review|done)
 * @param limit  Optional cap on the number of tasks returned (default 100, max 200)
 */
export function useMyTasks(status?: string, limit?: number) {
  const [tasks, setTasks] = useState<MyTaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Track the latest fetch token so an in-flight refetch can be ignored if
  // a newer one supersedes it (prevents races when status/limit change
  // quickly).
  const fetchTokenRef = useRef(0);
  const pendingRef = useRef(new Set<string>());
  const [pendingIds, setPendingIds] = useState<string[]>([]);

  const refetch = useCallback(async () => {
    const token = ++fetchTokenRef.current;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      params.set('limit', String(limit ?? 200));
      const all = new Map<string, MyTaskItem>();
      let offset = 0;
      do {
        params.set('offset', String(offset));
        const res = await fetch(`/api/tasks/my?${params}`, { cache: 'no-store' });
        if (!res.ok) throw new Error('Failed to load your tasks');
        const data = await res.json();
        if (token !== fetchTokenRef.current) return;
        for (const row of (data.tasks ?? []) as ApiMyTask[]) all.set(row.id, mapMyTask(row));
        if (limit || data.nextOffset == null || data.nextOffset <= offset) break;
        offset = data.nextOffset;
      } while (true);
      setTasks([...all.values()]);
    } catch (err) {
      if (token !== fetchTokenRef.current) return;
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      if (token === fetchTokenRef.current) setLoading(false);
    }
  }, [status, limit]);

  useEffect(() => {
    refetch();
    return () => { fetchTokenRef.current++; };
  }, [refetch]);

  /**
   * Optimistically toggle a task's completion state in the local list and
   * persist via `PATCH /api/tasks/:id`. On failure, refetch to restore the
   * server's canonical state.
   */
  const updateTask = useCallback(async (taskId: string, changes: MyTaskPatch) => {
    const before = tasks.find(t => t.id === taskId);
    if (!before || before.canEdit === false || pendingRef.current.has(taskId)) return false;
    pendingRef.current.add(taskId);
    setPendingIds(prev => [...prev, taskId]);
    const newStatus = changes.status ?? before.status;
    const progress = newStatus === 'done' ? 100 : before.status === 'done' ? 0 : before.progress;
    const patch = { ...changes, ...(changes.status !== undefined ? { progress } : {}) };
    const optimistic = { ...before, ...changes, dueDate: changes.dueDate === null ? undefined : changes.dueDate ?? before.dueDate, progress, completedAt: newStatus === 'done' ? before.completedAt || new Date().toISOString() : null };
    setTasks(prev => prev.map(t => t.id === taskId ? optimistic : t));
    try {
      const res = await apiUpdateTask(taskId, patch);
      if (!res.ok) throw new Error(res.error || 'Unable to save task');
      invalidateMyTasksBadge();
      return true;
    } catch (err) {
      setTasks(prev => prev.map(t => t.id === taskId ? before : t));
      toast.error('Failed to update task', { description: err instanceof Error ? err.message : 'Please try again' });
      return false;
    } finally {
      pendingRef.current.delete(taskId);
      setPendingIds(prev => prev.filter(id => id !== taskId));
    }
  }, [tasks]);

  const toggleComplete = useCallback(async (taskId: string) => {
    const before = tasks.find(t => t.id === taskId);
    if (!before) return false;
    return updateTask(taskId, { status: before.status === 'done' ? 'in_progress' : 'done' });
  }, [tasks, updateTask]);

  return { tasks, loading, error, refetch, toggleComplete, updateTask, pendingIds };
}
