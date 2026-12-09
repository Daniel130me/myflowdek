'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PortfolioView } from '@/features/flowdeck/components/views';
import { useFlowDeck } from '@/features/flowdeck/store/useFlowDeck';
import { useWorkspaces } from '@/features/flowdeck/hooks/useWorkspaces';
import { useProjects } from '@/features/flowdeck/hooks/useProjects';
import { AlertTriangle, X } from 'lucide-react';
import { type Project } from '@/features/flowdeck/model';
import { routes } from '@/shared/navigation/routes';
import { toast } from 'sonner';
import { ProjectListSkeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/**
 * Projects portfolio page — backed by the real API.
 *
 * Fetches projects from GET /api/workspaces/:id/projects (filtered to the
 * selected workspace) and creates via POST. Task counts come from the mock
 * store until the task backend is wired in a later phase.
 */
export default function ProjectsPortfolioPage() {
  const router = useRouter();
  const state = useFlowDeck();
  const wsHook = useWorkspaces();
  const {
    loading,
    error: loadError,
    refetch: refetchProjects,
    deleteProject,
    setFavorite,
    archiveProject,
    restoreProject,
    projects: workspaceProjects,
  } = useProjects(wsHook.selectedWorkspaceId);
  const projects = workspaceProjects;
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);
  const pendingRef = useRef(new Set<string>());
  const [pending, setPending] = useState<string[]>([]);
  const dialogRef = useRef<HTMLDivElement>(null);
  const canCreate = ['OWNER', 'ADMIN', 'MEMBER'].includes(wsHook.selectedWorkspace?.role ?? '');
  useEffect(() => { setProjectToDelete(null); }, [wsHook.selectedWorkspaceId]);
  useEffect(() => {
    if (!projectToDelete) return;
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLElement>('[data-cancel]')?.focus();
    return () => previous?.focus();
  }, [projectToDelete]);
  const perform = async (id: string, action: () => Promise<void>, failure: string) => {
    if (pendingRef.current.has(id)) return;
    pendingRef.current.add(id);
    setPending([...pendingRef.current]);
    try { await action(); }
    catch (error) { toast.error(error instanceof Error ? error.message : failure); }
    finally { pendingRef.current.delete(id); setPending([...pendingRef.current]); }
  };

  /** Open a project — set it as active and navigate to its overview. */
  const handleOpen = (id: string) => {
    state.openProject(id);
    router.push(routes.projectOverview(id));
  };

  /** Open the project creation modal, including the template picker. */
  const handleNew = () => { if (canCreate) router.push(routes.newProject()); };

  const handleDelete = async () => {
    if (!projectToDelete || deleting) return;
    setDeleting(true);
    try {
      await deleteProject(projectToDelete.id);
      toast.success('Project deleted');
      setProjectToDelete(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to delete project');
    } finally {
      setDeleting(false);
    }
  };

  if (wsHook.loading || (loading && Object.keys(projects).length === 0)) {
    return <ProjectListSkeleton />;
  }

  // A failed list fetch used to render the portfolio with zero projects and
  // the misleading "No projects match your search." copy (audit Table 5.1).
  // Show a retryable error instead when there is nothing to display.
  if (loadError && Object.keys(workspaceProjects).length === 0) {
    return (
      <div className="p-12 text-center">
        <AlertTriangle size={28} className="mb-3 inline-block text-amber" />
        <div className="mb-1 text-[15px] font-bold">Couldn't load your projects</div>
        <div className="mb-4 text-[13px] text-muted-foreground">{loadError}</div>
        <button
          onClick={() => void refetchProjects()}
          className="cursor-pointer rounded-btn border border-border bg-muted px-[18px] py-2 text-[13px] font-semibold"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!wsHook.selectedWorkspaceId) return <div className="p-8 text-center text-muted-foreground">Select a workspace to view projects.</div>;

  return (
    <>
      {loadError && <div role="alert" className="mb-3 rounded-lg border border-border p-3 text-sm">Project data may be outdated. <button className="underline" onClick={() => void refetchProjects()}>Retry</button></div>}
      <PortfolioView
        key={wsHook.selectedWorkspaceId}
        projects={projects}
        canCreate={canCreate}
        pendingIds={pending}
        searchQuery={state.searchQuery}
        onOpen={handleOpen}
        onDelete={(id) => setProjectToDelete(projects[id] ?? null)}
        onNew={handleNew}
        onEdit={handleOpen}
        onToggleFavorite={(id) => void perform(id, () => setFavorite(id, !projects[id]?.isFavorite), 'Failed to update favorite')}
        onArchive={(id) => void perform(id, async () => { await archiveProject(id); toast.success('Project archived'); }, 'Failed to archive project')}
        onRestore={(id) => void perform(id, async () => { await restoreProject(id); toast.success('Project restored'); }, 'Failed to restore project')}
      />
      {projectToDelete && (
      <div ref={dialogRef} onKeyDown={event => {
        if (event.key === "Escape" && !deleting) { event.preventDefault(); setProjectToDelete(null); }
        if (event.key === "Tab") {
          const buttons = Array.from(dialogRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
          const first = buttons[0], last = buttons[buttons.length - 1];
          if (!first || !last) { event.preventDefault(); return; }
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }
      }} role="dialog" aria-modal="true" aria-labelledby="delete-project-title" className="fixed inset-0 z-50 flex items-center justify-center p-5">
        <div onClick={() => !deleting && setProjectToDelete(null)} className="absolute inset-0 bg-[rgba(31,33,36,0.5)] backdrop-blur-[4px]" />
        <div className="relative w-[min(420px,100%)] rounded-2xl bg-card p-6 shadow-[0_20px_40px_rgba(0,0,0,0.15)]">
          <button onClick={() => setProjectToDelete(null)} disabled={deleting} title="Close" aria-label="Close" className={cn('absolute top-4 right-4 border-0 bg-transparent p-1 text-muted-foreground', deleting ? 'cursor-not-allowed' : 'cursor-pointer')}><X size={18} /></button>
          <div className="mb-3.5 flex h-10 w-10 items-center justify-center rounded-btn bg-red-soft text-red"><AlertTriangle size={20} /></div>
          <h2 id="delete-project-title" className="mb-2 mr-9 text-lg font-bold text-foreground">Delete project?</h2>
          <p className="mb-[22px] text-[13.5px] leading-snug text-muted-foreground">“{projectToDelete.name}” will be permanently deleted along with its tasks, files, and activity history. This action cannot be undone.</p>
          <div className="flex justify-end gap-2">
            <button data-cancel onClick={() => setProjectToDelete(null)} disabled={deleting} className={cn('rounded-btn border border-border bg-card px-4 py-[9px] text-[13px] font-semibold text-muted-foreground', deleting ? 'cursor-not-allowed' : 'cursor-pointer')}>Cancel</button>
            <button onClick={handleDelete} disabled={deleting} className={cn('rounded-btn border-0 px-4 py-[9px] text-[13px] font-bold text-white', deleting ? 'cursor-wait bg-border' : 'cursor-pointer bg-red')}>{deleting ? 'Deleting…' : 'Delete project'}</button>
          </div>
        </div>
      </div>
      )}
    </>
  );
}
