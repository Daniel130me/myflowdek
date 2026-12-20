import { useAppStore } from '@/features/core/store/useAppStore';
import type {
  Project,
  Task,
  FileItem,
  Tag,
  Comment,
  ActivityEntry,
  TimeLog,
  CustomColumn,
  Section,
} from '@/features/core/model';

export function useProjectById(projectId: string): Project | null {
  const state = useAppStore();
  return (projectId && state.projects[projectId]) || null;
}

export function useProjectTasks(projectId: string): Task[] {
  const state = useAppStore();
  return (projectId && state.tasksByProject[projectId]) || [];
}

export function useProjectFiles(projectId: string): FileItem[] {
  const state = useAppStore();
  return (projectId && state.filesByProject[projectId]) || [];
}

export function useProjectTags(projectId: string): Tag[] {
  const state = useAppStore();
  return (projectId && state.tagsByProject[projectId]) || [];
}

export function useProjectComments(projectId: string): Comment[] {
  const state = useAppStore();
  return (projectId && state.commentsByProject[projectId]) || [];
}

export function useProjectActivity(projectId: string): ActivityEntry[] {
  const state = useAppStore();
  return (projectId && state.activityByProject[projectId]) || [];
}

export function useProjectTimeLogs(projectId: string): TimeLog[] {
  const state = useAppStore();
  return (projectId && state.timeLogsByProject[projectId]) || [];
}

export function useProjectCustomFields(projectId: string): CustomColumn[] {
  const state = useAppStore();
  return (projectId && state.customColsByProject[projectId]) || [];
}

export function useProjectSections(projectId: string): Section[] {
  const state = useAppStore();
  return (projectId && state.sectionsByProject[projectId]) || [];
}
