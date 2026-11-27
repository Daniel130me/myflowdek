'use client';

import React from 'react';
import { X, UserPlus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { type Project } from '@/features/flowdeck/model';
import { useViewport } from '../../hooks/useViewport';
import { Avatar } from '../ui/Avatar';
import { Field } from '../ui/Field';
import { Modal } from '../ui/Modal';
import { selectClasses } from '../ui/styles';
import { cn } from '@/lib/utils';
import { useOptionalWorkspaceContext } from '@/providers/WorkspaceProvider';
import {
  apiAddProjectMember,
  apiRemoveProjectMember,
  apiUpdateProjectMember,
} from '@/lib/api-client';

/** Server member shape from GET /api/projects/:id/members. */
interface ProjectMember {
  user: { id: string; name: string | null; email: string; avatarColor?: string | null };
  role: 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
}

/** Workspace directory entry from GET /api/workspaces/:id/members. */
interface WorkspaceMember {
  userId: string;
  role: string;
  user: { id: string; name: string | null; email: string; avatarColor?: string | null };
}

const ROLES_ABLE_TO_CHANGE: ProjectMember['role'][] = ['MEMBER', 'VIEWER'];

/**
 * Share modal — genuine member management for the project.
 *
 * Replaces the previous false affordance (a fabricated shareable link pointing
 * at a domain that is not this product, a truncated people list, and a
 * View/Edit dropdown mutating only component state). Everything here talks to
 * the real members API:
 *   GET    /api/projects/:id/members          → real access list
 *   PATCH  /api/projects/:id/members/:userId  → change View/Editor role
 *   DELETE /api/projects/:id/members/:userId  → remove member
 *   POST   /api/projects/:id/members          → add a workspace member
 * Server-side capability checks (MANAGE_MEMBERS) are the source of truth —
 * the UI optimistically updates and reverts with an error toast when the
 * server rejects a change.
 */
export function ShareModal({ project, onClose }: { project: Project; onClose: () => void }) {
  const { isMobile } = useViewport();
  const workspace = useOptionalWorkspaceContext();

  const [members, setMembers] = React.useState<ProjectMember[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [candidates, setCandidates] = React.useState<WorkspaceMember[]>([]);
  const [candidateId, setCandidateId] = React.useState('');
  const [candidateAccess, setCandidateAccess] = React.useState<'VIEWER' | 'MEMBER'>('MEMBER');
  const [busy, setBusy] = React.useState(false);

  const loadMembers = React.useCallback(async () => {
    try {
      const res = await fetch(`/api/projects/${project.id}/members`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setMembers(data.members ?? []);
    } catch {
      toast.error('Could not load the people list');
    } finally {
      setLoading(false);
    }
  }, [project.id]);

  // Workspace directory (minus existing project members) powers "add member".
  React.useEffect(() => {
    if (!workspace?.selectedWorkspaceId) return;
    (async () => {
      try {
        const res = await fetch(`/api/workspaces/${workspace.selectedWorkspaceId}/members`);
        if (!res.ok) return;
        const data = await res.json();
        setCandidates(data.members ?? []);
      } catch {
        // Directory is an enhancement; the modal still works without it.
      }
    })();
  }, [workspace?.selectedWorkspaceId, members]);

  React.useEffect(() => { loadMembers(); }, [loadMembers]);

  const addable = candidates.filter(
    (c) => !members.some((m) => m.user.id === c.userId),
  );

  function changeAccess(member: ProjectMember, access: 'VIEWER' | 'MEMBER') {
    if (member.role === access) return;
    const snapshot = members;
    setMembers((prev) => prev.map((m) => (m.user.id === member.user.id ? { ...m, role: access } : m)));
    apiUpdateProjectMember(project.id, member.user.id, access).then((res) => {
      if (res.ok) {
        toast.success(`${member.user.name ?? member.user.email} is now ${access === 'VIEWER' ? 'a viewer' : 'an editor'}`);
        return;
      }
      setMembers(snapshot);
      toast.error('Could not change access', { description: res.error });
    });
  }

  function removeMember(member: ProjectMember) {
    const snapshot = members;
    setMembers((prev) => prev.filter((m) => m.user.id !== member.user.id));
    apiRemoveProjectMember(project.id, member.user.id).then((res) => {
      if (res.ok) {
        toast.success(`${member.user.name ?? member.user.email} removed`);
        return;
      }
      setMembers(snapshot);
      toast.error('Could not remove member', { description: res.error });
    });
  }

  async function addMember() {
    const candidate = addable.find((c) => c.userId === candidateId);
    if (!candidate || busy) return;
    setBusy(true);
    const res = await apiAddProjectMember(project.id, candidate.userId, candidateAccess);
    setBusy(false);
    if (!res.ok) {
      toast.error('Could not add member', { description: res.error });
      return;
    }
    toast.success(`${candidate.user.name ?? candidate.user.email} added`);
    setCandidateId('');
    loadMembers();
  }

  const roleLabel = (role: ProjectMember['role']) =>
    role === 'OWNER' ? 'Owner' : role === 'ADMIN' ? 'Admin' : role === 'MEMBER' ? 'Editor' : 'Viewer';

  return (
    <Modal
      open
      onClose={onClose}
      label={`Share ${project.name}`}
      variant={isMobile ? 'bottom-sheet' : 'center'}
      zIndex={50}
      className={isMobile ? undefined : 'max-h-[85vh] p-5 pb-7 shadow-[0_-4px_20px_rgba(0,0,0,0.1)]'}
    >
      <div className="mb-4 flex justify-between">
        <h3 className="m-0 text-lg">Share {project.name}</h3>
        <button onClick={onClose} aria-label="Close" className="cursor-pointer border-0 bg-transparent p-1"><X size={18} /></button>
      </div>

        <Field label="Add people">
          {addable.length === 0 ? (
            <p className="m-0 text-[13px] text-muted-foreground">
              Everyone in the workspace already has access.
            </p>
          ) : (
            <div className="flex gap-2">
              <select
                value={candidateId}
                onChange={(e) => setCandidateId(e.target.value)}
                className={cn(selectClasses, 'flex-1 text-[13px]')}
                aria-label="Choose a workspace member"
              >
                <option value="">Choose a person…</option>
                {addable.map((c) => (
                  <option key={c.userId} value={c.userId}>{c.user.name ?? c.user.email}</option>
                ))}
              </select>
              <select
                value={candidateAccess}
                onChange={(e) => setCandidateAccess(e.target.value as 'VIEWER' | 'MEMBER')}
                className={cn(selectClasses, 'w-auto px-2.5 py-2 text-[13px]')}
                aria-label="Access level for the new member"
              >
                <option value="MEMBER">Edit</option>
                <option value="VIEWER">View</option>
              </select>
              <button
                onClick={addMember}
                disabled={!candidateId || busy}
                className={cn(
                  'flex min-h-11 items-center gap-1 whitespace-nowrap rounded-btn border-0 px-3.5 text-[13px] font-bold text-white',
                  !candidateId || busy ? 'cursor-not-allowed bg-border' : 'cursor-pointer bg-primary',
                )}
              >
                <UserPlus size={14} /> Add
              </button>
            </div>
          )}
        </Field>

        <Field label="People with access">
          <div className="flex flex-col gap-2">
            {loading && <p className="m-0 text-[13px] text-muted-foreground">Loading…</p>}
            {!loading && members.length === 0 && (
              <p className="m-0 text-[13px] text-muted-foreground">No members yet.</p>
            )}
            {members.map((m) => (
              <div key={m.user.id} className="flex min-h-11 items-center gap-2">
                <Avatar id={m.user.id} size={26} />
                <span className="min-w-0 flex-1 truncate text-sm">
                  {m.user.name ?? m.user.email}
                </span>
                {ROLES_ABLE_TO_CHANGE.includes(m.role) ? (
                  <>
                    <select
                      value={m.role}
                      onChange={(e) => changeAccess(m, e.target.value as 'VIEWER' | 'MEMBER')}
                      className={cn(selectClasses, 'w-auto px-2.5 py-2 text-[13px]')}
                      aria-label={`Access for ${m.user.name ?? m.user.email}`}
                    >
                      <option value="VIEWER">View</option>
                      <option value="MEMBER">Edit</option>
                    </select>
                    <button
                      onClick={() => removeMember(m)}
                      aria-label={`Remove ${m.user.name ?? m.user.email}`}
                      className="flex cursor-pointer border-0 bg-transparent p-1.5 text-muted-foreground"
                    >
                      <Trash2 size={15} />
                    </button>
                  </>
                ) : (
                  <span className="px-1.5 text-xs text-muted-foreground">{roleLabel(m.role)}</span>
                )}
              </div>
            ))}
          </div>
        </Field>
    </Modal>
  );
}
