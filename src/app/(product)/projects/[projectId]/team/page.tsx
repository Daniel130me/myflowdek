'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, notFound } from 'next/navigation';
import { Users, UserPlus, UserMinus, Crown } from 'lucide-react';
import { useFlowDeck } from '@/features/flowdeck/store/useFlowDeck';
import { useAuth } from '@/features/flowdeck/components/auth';
import { getSingleParam } from '@/shared/utils/routeParams';
import { toast } from 'sonner';
import { TableSkeleton } from '@/components/ui/skeleton';
import { fetchJson } from '@/lib/fetch-json';
import { useOptionalWorkspaceContext } from '@/providers/WorkspaceProvider';
import { dataColorStyle } from '@/features/flowdeck/model/palette';
import { cn } from '@/lib/utils';

interface ProjectMember {
  userId: string;
  role: string;
  isFavorite: boolean;
  joinedAt: string;
  user: { id: string; name: string | null; email: string; avatarColor: string | null; jobTitle: string | null };
}

/** Shared button chrome (was `btnStyle`). */
const BTN_CLASSES = 'min-h-11 w-full cursor-pointer rounded-lg border-0 bg-primary px-4 py-2.5 text-[13px] font-semibold text-primary-foreground';

/**
 * Project Team page — shows project members with role management.
 *
 * Fetches from GET /api/projects/:id/members and allows:
 *   - Change role (PATCH) — OWNER/ADMIN only
 *   - Remove member (DELETE) — OWNER/ADMIN only
 *   - Leave project (DELETE self) — any member
 */
export default function ProjectTeamPage() {
  const params = useParams();
  const projectId = getSingleParam(params.projectId);
  const state = useFlowDeck();
  const auth = useAuth();
  const workspace = useOptionalWorkspaceContext();

  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [workspaceMembers, setWorkspaceMembers] = useState<ProjectMember[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);

  if (!projectId) notFound();

  // Populate the Add Member picker with the workspace directory (minus
  // existing project members) — the modal used to be a dead-end (audit H-13).
  useEffect(() => {
    if (!showAddModal || !workspace?.selectedWorkspaceId) return;
    (async () => {
      const res = await fetchJson<{ members: ProjectMember[] }>(`/api/workspaces/${workspace.selectedWorkspaceId}/members`);
      if (res.ok) setWorkspaceMembers(res.data.members ?? []);
    })();
  }, [showAddModal, workspace?.selectedWorkspaceId]);

  const fetchMembers = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setLoadError(false);
    try {
      const res = await fetch(`/api/projects/${projectId}/members`);
      if (!res.ok) throw new Error('Unable to load members');
      setMembers((await res.json()).members ?? []);
    } catch { setLoadError(true); }
    finally { setLoading(false); }
  }, [projectId]);

  useEffect(() => { fetchMembers(); }, [fetchMembers]);

  // Determine current user's role for authorization.
  const currentMember = members.find(m => m.user.email === auth.user?.email);
  const canManage = currentMember?.role === 'OWNER' || currentMember?.role === 'ADMIN';

  const handleChangeRole = async (userId: string, role: string) => {
    const res = await fetchJson(`/api/projects/${projectId}/members/${userId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
    if (!res.ok) {
      toast.error('Failed to update role', { description: res.error });
      return;
    }
    toast.success('Role updated');
    fetchMembers();
  };

  const handleRemove = async (userId: string) => {
    if (!window.confirm('Remove this member from the project?')) return;
    const res = await fetchJson(`/api/projects/${projectId}/members/${userId}`, { method: 'DELETE' });
    if (!res.ok) {
      toast.error('Failed to remove member', { description: res.error });
      return;
    }
    toast.success('Member removed');
    fetchMembers();
  };

  const handleAddMember = async (userId: string) => {
    const res = await fetchJson(`/api/projects/${projectId}/members`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, role: 'MEMBER' }),
    });
    if (!res.ok) {
      toast.error('Failed to add member', { description: res.error });
      return;
    }
    toast.success('Member added');
    setShowAddModal(false);
    fetchMembers();
  };

  const tasks = state.tasksByProject[projectId!] ?? [];
  const timeLogs = state.timeLogsByProject[projectId!] ?? [];

  if (loading) {
    return <TableSkeleton />;
  }

  if (loadError) return <div className="rounded-xl border border-border bg-card p-4 text-sm">Could not load team members. <button onClick={fetchMembers} className="font-semibold text-primary">Retry</button></div>;
  return (
    <div className="mx-auto w-full min-w-0 max-w-[800px] px-0 py-2 sm:p-5 text-foreground">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-lg sm:text-[22px] font-extrabold">
          <Users size={22} className="text-primary" /> Team ({members.length})
        </h1>
        {canManage && (
          <button onClick={() => setShowAddModal(true)} className="flex cursor-pointer items-center gap-1.5 rounded-lg border-0 min-h-11 bg-primary px-4 py-2 text-[13px] font-semibold text-primary-foreground">
            <UserPlus size={15} /> Add Member
          </button>
        )}
      </div>

      {/* Members list */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {members.map(m => (
          <div key={m.userId} className="flex flex-wrap items-center gap-2 border-b border-line-soft px-3 py-3 sm:gap-3 sm:px-4">
            <div
              style={dataColorStyle(m.user.avatarColor ?? '#C2410C')}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-(--data-color) text-sm font-semibold text-white"
            >
              {m.user.name?.[0]?.toUpperCase() ?? '?'}
            </div>
            <div className="min-w-0 flex-1 basis-[calc(100%-56px)] sm:basis-auto">
              <div className="text-sm font-semibold">
                {m.user.name ?? m.user.email}
                {m.user.email === auth.user?.email && <span className="ml-2 text-xs text-muted-foreground">(you)</span>}
              </div>
              <div className="break-all text-xs text-muted-foreground">{m.user.email} · {m.user.jobTitle ?? 'Team member'}</div>
            </div>
            {m.role === 'OWNER' ? (
              <span className="flex items-center gap-1 rounded-md bg-amber-soft px-2.5 py-[3px] text-[11px] font-semibold text-amber">
                <Crown size={12} /> Owner
              </span>
            ) : canManage && m.user.email !== auth.user?.email ? (
              <>
                <select
                  value={m.role}
                  onChange={e => handleChangeRole(m.userId, e.target.value)}
                  className="cursor-pointer min-h-11 rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground text-[13px] outline-none"
                >
                  <option value="ADMIN">Admin</option>
                  <option value="MEMBER">Member</option>
                  <option value="VIEWER">Viewer</option>
                </select>
                <button onClick={() => handleRemove(m.userId)} className="cursor-pointer border-0 bg-transparent p-1" title="Remove">
                  <UserMinus size={16} className="text-red" />
                </button>
              </>
            ) : (
              <span className="rounded-md bg-muted px-2.5 py-[3px] text-[11px] font-semibold text-muted-foreground">
                {m.role}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Add member modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-[rgba(0,0,0,0.4)]"
          onClick={() => setShowAddModal(false)}
        >
          <div className="w-[calc(100%-24px)] max-w-[400px] max-h-[85dvh] overflow-y-auto rounded-xl bg-card p-4 sm:p-6" onClick={e => e.stopPropagation()}>
            <h3 className="mb-4 text-base font-bold">Add workspace member to project</h3>
            <p className="mb-4 text-[13px] text-muted-foreground">
              Select a workspace member to add to this project. They will be added as a MEMBER.
            </p>
            {/* Addable = workspace directory minus current project members */}
            {(() => {
              const addable = workspaceMembers.filter(w => !members.some(m => m.user.id === w.user.id));
              if (addable.length === 0) {
                return (
                  <p className="mb-2 text-[13px] text-muted-foreground">
                    Everyone in the workspace already has access, or the directory is still loading. To add new
                    people, invite them from Workspace Settings first.
                  </p>
                );
              }
              return (
                <div className="flex max-h-[300px] flex-col gap-1.5 overflow-y-auto">
                  {addable.map(w => (
                    <div key={w.user.id} className="flex items-center gap-2">
                      <span className="flex-1 text-[13.5px] text-foreground">
                        {w.user.name ?? w.user.email}
                        <span className="text-xs text-muted-foreground"> · {w.user.email}</span>
                      </span>
                      <button onClick={() => handleAddMember(w.user.id)} className={cn(BTN_CLASSES, 'w-auto px-3.5 py-[7px]')}>
                        Add
                      </button>
                    </div>
                  ))}
                </div>
              );
            })()}
            <button onClick={() => setShowAddModal(false)} className={cn(BTN_CLASSES, 'mt-4 bg-border text-foreground')}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
