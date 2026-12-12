'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { Task, TaskStatus, TaskPriority } from '@/features/flowdeck/model';
import { toDateInputValue } from '@/shared/utils/date-only';

/** Shape returned by GET /api/projects/:id/tasks. */
interface ApiTask {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  status: string;
  priority: string;
  startDate: string | null;
  dueDate: string | null;
  duration: number;
  progress: number;
  sortOrder: number;
  isMilestone: boolean;
  /** Sheet formatting fields (audit H-04) — hydrated since the fix. */
  bold?: boolean;
  color?: string | null;
  level?: number;
  recurrence?: string | null;
  assigneeId: string | null;
  parentId: string | null;
  sectionId: string | null;
  completedAt: string | null;
  createdAt?: string;
  /** Relationship collections — hydrated by `listTasks` via Prisma relations. */
  dependencies?: { dependsOnId: string }[];
  tags?: { tagId: string }[];
  followers?: { userId: string }[];
  /** Per-task custom-field values joined with the field's `key`. (item 4) */
  customFieldValues?: {
    fieldId: string;
    value: string | null;
    field: { key: string };
  }[];
}

/**
 * Map the API task shape to the frontend Task type. Exported so the store
 * can re-sync canonical task lists straight from GET responses when a
 * failed optimistic mutation needs server truth instead of a stale
 * client-side snapshot.
 *
 * Custom-field values are joined onto the task as `customFields: Record<key,
 * value>` so the existing UI (SheetView, TaskDetailPanel) can read/write them
 * without changes. Empty/null values are skipped so the record only contains
 * actually-populated fields.
 */
export function mapApiTask(api: ApiTask): Task {
  const customFields: Record<string, string> | undefined =
    api.customFieldValues && api.customFieldValues.length > 0
      ? api.customFieldValues.reduce<Record<string, string>>((acc, v) => {
          if (v.value !== null && v.value !== '') acc[v.field.key] = v.value;
          return acc;
        }, {})
      : undefined;
  return {
    id: api.id,
    projectId: api.projectId,
    name: api.name,
    description: api.description ?? undefined,
    status: api.status as TaskStatus,
    assignee: api.assigneeId ?? '',
    start: toDateInputValue(api.startDate),
    duration: api.duration,
    dueDate: api.dueDate ?? undefined,
    progress: api.progress,
    priority: api.priority as TaskPriority,
    deps: (api.dependencies ?? []).map(d => d.dependsOnId),
    tags: (api.tags ?? []).map(t => t.tagId),
    followers: (api.followers ?? []).map(f => f.userId),
    parentId: api.parentId ?? null,
    sectionId: api.sectionId ?? null,
    milestone: api.isMilestone,
    bold: api.bold ?? false,
    color: api.color ?? null,
    level: api.level ?? 0,
    recurrence: api.recurrence ?? null,
    createdAt: api.createdAt ?? undefined,
    ...(customFields ? { customFields } : {}),
  };
}

/**
 * Hook that fetches tasks for a project from the API.
 * Returns `{ tasks, loading, error, refetch, createTask }`.
 */
export function useTasks(projectId: string | null) {
  const [tasks, setTasks] = useState<Task[]>([]);
  // A direct task URL starts with an empty store. Mark the request as loading
  // immediately so consumers do not interpret that first empty render as a
  // confirmed missing task before the effect can fetch the project tasks.
  const [loading, setLoading] = useState(Boolean(projectId));
  const [requestedProjectId, setRequestedProjectId] = useState<string | null>(projectId);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const refetch = useCallback(async () => {
    if (!projectId) return;
    const token = ++requestId.current;
    setRequestedProjectId(projectId);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/tasks`);
      if (!res.ok) throw new Error('Failed to load tasks');
      const data = await res.json();
      if (token === requestId.current) setTasks((data.tasks ?? []).map(mapApiTask));
    } catch (err) {
      if (token === requestId.current) setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      if (token === requestId.current) setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    refetch();
    return () => { requestId.current++; };
  }, [refetch]);

  const createTask = useCallback(
    async (input: { name: string; description?: string; status?: string; priority?: string }) => {
      if (!projectId) return null;
      const res = await fetch(`/api/projects/${projectId}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new Error('Failed to create task');
      const data = await res.json();
      const mapped = mapApiTask(data.task as ApiTask);
      setTasks((prev) => [...prev, mapped]);
      return mapped;
    },
    [projectId],
  );

  return {
    tasks,
    loading: Boolean(projectId) && (loading || requestedProjectId !== projectId),
    error,
    refetch,
    createTask,
  };
}
