'use client';

import { useCallback, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { apiCreateProject, apiCreateProjectFromTemplate } from '@/lib/api-client';
import { routes } from '@/shared/navigation/routes';
import { useWorkspaces } from './useWorkspaces';
import { mapProject, PROJECT_CREATED_EVENT, type ApiProject } from './useProjects';
import { useAppStore } from '../store/useAppStore';

interface ProjectFormInput {
  name: string;
  color: string;
  start: string;
  end: string;
}

/** Shared persistence flow used by both full-page and intercepted modals. */
export function useProjectCreation(options: { navigateOnCreate?: boolean; navigateOnTemplateCreate?: boolean } = {}) {
  const router = useRouter();
  const { selectedWorkspaceId } = useWorkspaces();
  const { upsertProject } = useAppStore();
  const [creating, setCreating] = useState(false);
  const inFlight = useRef(false);
  const activeWorkspace = useRef(selectedWorkspaceId);
  activeWorkspace.current = selectedWorkspaceId;

  const finish = useCallback((apiProject: ApiProject, workspaceId: string, navigate = true) => {
    const project = mapProject(apiProject);
    if (activeWorkspace.current === workspaceId) upsertProject(project);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(PROJECT_CREATED_EVENT, {
        detail: { workspaceId, project },
      }));
    }
    toast.success('Project created', { description: project.name });
    if (navigate && activeWorkspace.current === workspaceId) router.push(routes.projectOverview(project.id));
    return true;
  }, [router, upsertProject]);

  const createBlank = useCallback(async (input: ProjectFormInput) => {
    if (!selectedWorkspaceId || inFlight.current) return false;
    inFlight.current = true;
    setCreating(true);
    try {
      const result = await apiCreateProject(selectedWorkspaceId, {
        name: input.name,
        color: input.color,
        ...(input.start ? { startDate: input.start } : {}),
        ...(input.end ? { endDate: input.end } : {}),
      });
      if (!result.ok || !result.data?.project) {
        throw new Error(result.error ?? 'Failed to create project');
      }
      return finish(result.data.project as unknown as ApiProject, selectedWorkspaceId, options.navigateOnCreate !== false);
    } catch (error) {
      toast.error('Failed to create project', {
        description: error instanceof Error ? error.message : 'Unknown error',
      });
      return false;
    } finally {
      inFlight.current = false;
      setCreating(false);
    }
  }, [finish, options.navigateOnCreate, selectedWorkspaceId]);

  const createFromTemplate = useCallback(async (
    templateId: string,
    name: string,
    color: string,
    start: string,
    end: string,
  ) => {
    if (!selectedWorkspaceId || inFlight.current) return false;
    inFlight.current = true;
    setCreating(true);
    try {
      const result = await apiCreateProjectFromTemplate(selectedWorkspaceId, {
        templateId,
        name,
        color,
        startDate: start,
        endDate: end,
      });
      if (!result.ok || !result.data?.project) {
        throw new Error(result.error ?? 'Failed to create project from template');
      }
      return finish(result.data.project as unknown as ApiProject, selectedWorkspaceId, options.navigateOnTemplateCreate !== false);
    } catch (error) {
      toast.error('Failed to create project from template', {
        description: error instanceof Error ? error.message : 'Unknown error',
      });
      return false;
    } finally {
      inFlight.current = false;
      setCreating(false);
    }
  }, [finish, options.navigateOnTemplateCreate, selectedWorkspaceId]);

  return { createBlank, createFromTemplate, creating };
}
