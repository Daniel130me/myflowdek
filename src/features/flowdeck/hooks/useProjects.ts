'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { Project, MemberInfo } from '@/features/flowdeck/model';
import { toDateInputValue } from '@/shared/utils/date-only';
import { useFlowDeck } from '@/features/flowdeck/store/useFlowDeck';
import {
  apiArchiveProject,
  apiDeleteProject,
  apiRestoreProject,
  apiSetProjectFavorite,
} from '@/lib/api-client';

/** Shape returned by GET /api/workspaces/:id/projects. */
export interface ApiProject {
  id: string;
  name: string;
  description: string | null;
  color: string;
  startDate: string | null;
  endDate: string | null;
  isArchived: boolean;
  ownerId: string;
  workspaceId: string;
  _count: { members: number; tasks: number };
  role: string;
  updatedAt?: string;
  isFavorite: boolean;
  members?: string[];
  /** Name/colour of each member, used to fill the shared member directory. */
  memberProfiles?: ApiMemberProfile[];
  portfolio?: NonNullable<Project['portfolio']>;
}

/** Minimal member profile included with each project in the list response. */
export interface ApiMemberProfile {
  id: string;
  name: string;
  avatarColor: string | null;
  jobTitle: string | null;
}

/** Map list-response member profiles to the member directory shape. */
export function mapMemberProfiles(projects: ApiProject[]): MemberInfo[] {
  const byId = new Map<string, MemberInfo>();
  for (const project of projects) {
    for (const profile of project.memberProfiles ?? []) {
      byId.set(profile.id, {
        id: profile.id,
        name: profile.name,
        role: profile.jobTitle ?? undefined,
        color: profile.avatarColor ?? undefined,
      });
    }
  }
  return [...byId.values()];
}

export const PROJECT_CREATED_EVENT = 'flowdeck:project-created';

interface ProjectCreatedEventDetail {
  workspaceId: string;
  project: Project;
}

/** Map the API project shape to the frontend Project type. */
export function mapProject(api: ApiProject): Project {
  return {
    id: api.id,
    name: api.name,
    color: api.color,
    start: toDateInputValue(api.startDate),
    end: toDateInputValue(api.endDate),
    description: api.description ?? undefined,
    isFavorite: api.isFavorite,
    role: api.role,
    updatedAt: api.updatedAt,
    isArchived: api.isArchived,
    members: api.members ?? [],
    portfolio: api.portfolio,
  };
}

/**
 * Hook that fetches projects for a workspace from the API and syncs the
 * results into the shared Zustand store (`syncProjects`).
 *
 * Phase 8 (item 26): every consumer reads projects from the store, so the
 * sidebar/portfolio/task-detail panels all stay in sync. Returns a local
 * `projects` copy too, for callers that still read directly (e.g. the
 * portfolio page).
 */
export function useProjects(workspaceId: string | null) {
  const [projects, setProjects] = useState<Record<string, Project>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { syncProjects, upsertProject, removeProjectFromCache, registerMembers } = useFlowDeck();
  const requestId = useRef(0);
  const activeWorkspace = useRef(workspaceId);
  activeWorkspace.current = workspaceId;
  const [loadedWorkspace, setLoadedWorkspace] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!workspaceId) return;
    const id = ++requestId.current;
    const isCurrent = () => activeWorkspace.current === workspaceId && requestId.current === id;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/projects?includeArchived=true`);
      if (!res.ok) throw new Error('Failed to load projects');
      const data = await res.json();
      const apiProjects = (data.projects ?? []) as ApiProject[];
      const mapped: Record<string, Project> = {};
      for (const p of apiProjects) {
        mapped[p.id] = mapProject(p);
      }
      if (!isCurrent()) return;
      // Fill the member directory so avatars on project cards show names,
      // not initials derived from raw user ids.
      registerMembers(mapMemberProfiles(apiProjects));
      setProjects(mapped);
      setLoadedWorkspace(workspaceId);
      // Sync the API results into the shared store so every consumer (sidebar,
      // portfolio, project layout) sees real data instead of the mock seed.
      syncProjects(workspaceId, mapped);
    } catch (err) {
      if (isCurrent()) {
        setError(err instanceof Error ? err.message : 'Unknown error');
        setLoadedWorkspace(workspaceId);
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [workspaceId, syncProjects, registerMembers]);

  useEffect(() => {
    setProjects({});
    setLoadedWorkspace(null);
    setError(null);
    if (workspaceId) void refetch();
    else setLoading(false);
    return () => { requestId.current += 1; };
  }, [workspaceId, refetch]);

  useEffect(() => {
    function handleProjectCreated(event: Event) {
      const detail = (event as CustomEvent<ProjectCreatedEventDetail>).detail;
      if (!detail || detail.workspaceId !== workspaceId) return;
      setProjects((previous) => ({ ...previous, [detail.project.id]: detail.project }));
      void refetch();
    }

    window.addEventListener(PROJECT_CREATED_EVENT, handleProjectCreated);
    return () => window.removeEventListener(PROJECT_CREATED_EVENT, handleProjectCreated);
  }, [workspaceId, refetch]);

  /** Create a new project via the API and add it to the local + shared store. */
  const createProject = useCallback(
    async (input: { name: string; description?: string; color?: string }) => {
      if (!workspaceId) return null;
      const res = await fetch(`/api/workspaces/${workspaceId}/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? 'Failed to create project');
      }
      const data = await res.json();
      const mapped = mapProject(data.project as ApiProject);
      if (activeWorkspace.current === workspaceId) {
        setProjects((prev) => ({ ...prev, [mapped.id]: mapped }));
        upsertProject(mapped);
        void refetch();
      }
      return mapped;
    },
    [workspaceId, upsertProject, refetch],
  );

  // Refresh authoritative data after mutations. The request sequence and
  // workspace guard prevent late responses from overwriting a newer list.
  const deleteProject = useCallback(async (projectId: string) => {
    const result = await apiDeleteProject(projectId);
    if (!result.ok) throw new Error(result.error ?? 'Failed to delete project');
    if (activeWorkspace.current === workspaceId) {
      setProjects(previous => {
        const next = { ...previous };
        delete next[projectId];
        return next;
      });
      removeProjectFromCache(projectId);
      await refetch();
    }
  }, [workspaceId, removeProjectFromCache, refetch]);

  const setFavorite = useCallback(async (projectId: string, favorite: boolean) => {
    const result = await apiSetProjectFavorite(projectId, favorite);
    if (!result.ok) throw new Error(result.error ?? 'Failed to update favorite');
    if (activeWorkspace.current === workspaceId) await refetch();
  }, [workspaceId, refetch]);

  const archiveProject = useCallback(async (projectId: string) => {
    const result = await apiArchiveProject(projectId);
    if (!result.ok) throw new Error(result.error ?? 'Failed to archive project');
    if (activeWorkspace.current === workspaceId) await refetch();
  }, [workspaceId, refetch]);

  const restoreProject = useCallback(async (projectId: string) => {
    const result = await apiRestoreProject(projectId);
    if (!result.ok) throw new Error(result.error ?? 'Failed to restore project');
    if (activeWorkspace.current === workspaceId) await refetch();
  }, [workspaceId, refetch]);

  return {
    projects: loadedWorkspace === workspaceId ? projects : {},
    loading: loading || Boolean(workspaceId && loadedWorkspace !== workspaceId),
    error: loadedWorkspace === workspaceId ? error : null,
    refetch,
    createProject,
    deleteProject,
    setFavorite,
    archiveProject,
    restoreProject,
  };
}
