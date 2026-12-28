'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Building2, Users, Mail, Settings, Trash2, Crown, Shield, UserMinus, Send, HardDrive, AlertTriangle, X, RotateCw, Lightbulb } from 'lucide-react';
import { useWorkspaces } from '@/features/core/hooks/useWorkspaces';
import { useAuth } from '@/features/core/components/auth';
import { useViewport } from '@/features/core/hooks/useViewport';
import { toast } from 'sonner';
import { fetchJson } from '@/lib/fetch-json';
import { useConfirmDialog } from '@/features/core/components/ui';
import { formatDate } from '@/shared/utils/format';
import { dataColorStyle } from '@/features/core/model/palette';
import { cn } from '@/lib/utils';
import { SettingsSection } from '@/features/core/components/settings/SettingsSection';
import { AccountSettings } from '@/features/core/components/settings/AccountSettings';
import { AccountSecuritySettings } from '@/features/account/AccountSecuritySettings';
import { WorkspaceActivityLog } from '@/features/workspaces/WorkspaceActivityLog';
import { TimeAndCheckInSettings } from '@/features/core/components/settings/TimeAndCheckInSettings';
import { describeLocalTime } from '@/shared/time/time-zone';
import { extractErrorMessage } from '@/lib/api-client';
import { TableSkeleton } from '@/components/ui/skeleton';
import { showAllPageGuides } from '@/features/core/components/ui/PageExample';

interface WorkspaceMember {
  userId: string;
  role: string;
  joinedAt: string;
  user: { id: string; name: string | null; email: string; avatarColor: string | null; jobTitle: string | null; timezone?: string | null };
}

interface Invitation {
  id: string;
  email: string;
  role: string;
  status: string;
  expiresAt: string;
  createdAt: string;
}

type StorageProvider = 'GOOGLE_DRIVE';

interface StorageConnection {
  id: string;
  provider: StorageProvider;
  providerEmail: string | null;
  status?: 'connected' | 'reconnect_required' | 'unavailable';
}

const storageProviders = [
  { provider: 'GOOGLE_DRIVE' as const, slug: 'google-drive', label: 'Google Drive' },
];

/* ---- shared classes (were inline-style objects) ---- */
const LABEL_CLASSES = 'mb-1.5 block text-[13px] font-semibold text-foreground';
const INPUT_CLASSES = 'min-w-0 flex-1 rounded-lg border border-border px-3 py-2.5 text-sm outline-none';
const SELECT_CLASSES = 'cursor-pointer rounded-lg border border-border px-2.5 py-2 text-[13px] outline-none';
const BTN_PRIMARY_CLASSES = 'cursor-pointer whitespace-nowrap rounded-lg border-0 bg-primary px-4 py-2.5 text-[13px] font-semibold text-white';
const META_CLASSES = 'text-xs text-muted-foreground';
const ROW_BASE = 'flex flex-wrap gap-2.5 border-b border-line-soft py-2.5';
const ICON_BTN_CLASSES = 'flex cursor-pointer items-center border-0 bg-transparent p-1';
const BADGE_MUTED = 'rounded-md bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground';
const BADGE_OWNER = 'rounded-md bg-amber-soft px-2 py-0.5 text-[11px] font-semibold text-amber';
const AVATAR_CLASSES = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold text-white';

/**
 * Workspace Settings page — accessible from the sidebar.
 *
 * Shows:
 *   - Workspace name (rename)
 *   - Members list (with role management)
 *   - Pending invitations (revoke)
 *   - Danger zone (transfer ownership, delete workspace)
 */
export default function WorkspaceSettingsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const ws = useWorkspaces();
  const auth = useAuth();
  const { isMobile } = useViewport();
  const workspaceId = ws.selectedWorkspaceId;
  const selectedWs = ws.selectedWorkspace;
  const confirmDialog = useConfirmDialog();

  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [storageConnections, setStorageConnections] = useState<StorageConnection[]>([]);
  // `loaded` is false only until the first fetch for this workspace returns:
  // counts and empty states wait for it, while later refreshes (after an
  // invite or role change) keep showing the current lists instead of a
  // "Loading…" flash and a "(0)" count.
  const [loaded, setLoaded] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('MEMBER');
  const [inviting, setInviting] = useState(false);
  const [revokingInvitationId, setRevokingInvitationId] = useState<string | null>(null);
  const [invitationToRevoke, setInvitationToRevoke] = useState<Invitation | null>(null);
  const [resendingInvitationId, setResendingInvitationId] = useState<string | null>(null);

  const processedToastRef = useRef<string | null>(null);

  useEffect(() => {
    const storageParam = searchParams.get('storage');
    const storageErrorParam = searchParams.get('storage_error');

    if (storageParam === 'connected' && processedToastRef.current !== 'connected') {
      processedToastRef.current = 'connected';
      toast.success('Cloud storage connected successfully');
      router.replace('/settings');
    } else if (storageErrorParam && processedToastRef.current !== storageErrorParam) {
      processedToastRef.current = storageErrorParam;
      toast.error('Cloud storage connection failed', { description: storageErrorParam });
      router.replace('/settings');
    }
  }, [searchParams, router]);

  useEffect(() => {
    if (selectedWs) setName(selectedWs.name);
  }, [selectedWs]);

  // A different workspace starts from an empty, not-yet-loaded state.
  useEffect(() => {
    setLoaded(false);
    setMembers([]);
    setInvitations([]);
  }, [workspaceId]);

  const fetchAll = useCallback(async () => {
    if (!workspaceId) return;
    try {
      const [memRes, invRes, storageRes] = await Promise.all([
        fetch(`/api/workspaces/${workspaceId}/members`),
        fetch(`/api/workspaces/${workspaceId}/invitations`),
        fetch('/api/storage/connections'),
      ]);
      if (memRes.ok) setMembers((await memRes.json()).members ?? []);
      if (invRes.ok) setInvitations((await invRes.json()).invitations ?? []);
      if (storageRes.ok) setStorageConnections((await storageRes.json()).connections ?? []);
    } catch { /* network error */ }
    finally { setLoaded(true); }
  }, [workspaceId]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const handleRename = async () => {
    if (!workspaceId || !name.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      if (!res.ok) throw new Error();
      toast.success('Workspace renamed');
    } catch { toast.error('Failed to rename workspace'); }
    finally { setSaving(false); }
  };

  const handleInvite = async () => {
    if (!workspaceId || !inviteEmail.trim()) return;
    setInviting(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/invitations`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? 'Failed');
      }
      toast.success(`Invitation sent to ${inviteEmail.trim()}`);
      setInviteEmail('');
      fetchAll();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed to send invitation'); }
    finally { setInviting(false); }
  };

  const handleRevokeInvitation = async (invitationId: string): Promise<boolean> => {
    if (!workspaceId) return false;
    setRevokingInvitationId(invitationId);
    try {
      const response = await fetch(
        '/api/workspaces/' + workspaceId + '/invitations/' + invitationId,
        { method: 'DELETE' },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error ?? 'Failed to revoke invitation');
      }

      setInvitations((current) => current.filter(({ id }) => id !== invitationId));
      toast.success('Invitation removed. You can invite this email again.');
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to revoke invitation',
      );
      return false;
    } finally {
      setRevokingInvitationId(null);
    }
  };

  const handleResendInvitation = async (invitation: Invitation) => {
    if (!workspaceId || resendingInvitationId) return;
    setResendingInvitationId(invitation.id);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/invitations/${invitation.id}/resend`, { method: 'POST' });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(extractErrorMessage(data, res.status));
      const renewed: Invitation = data.invitation;
      setInvitations((current) => current.map((item) => (item.id === renewed.id ? { ...item, ...renewed } : item)));
      toast.success(`Invitation sent again to ${invitation.email}`, {
        description: 'The earlier link no longer works.',
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not resend the invitation');
    } finally {
      setResendingInvitationId(null);
    }
  };

  const confirmRevokeInvitation = async () => {
    if (!invitationToRevoke) return;
    const removed = await handleRevokeInvitation(invitationToRevoke.id);
    if (removed) setInvitationToRevoke(null);
  };

  const handleRemoveMember = async (userId: string) => {
    if (!workspaceId) return;
    const res = await fetchJson(`/api/workspaces/${workspaceId}/members/${userId}`, { method: 'DELETE' });
    if (!res.ok) {
      toast.error('Failed to remove member', { description: res.error });
      return;
    }
    toast.success('Member removed');
    fetchAll();
  };

  const handleChangeRole = async (userId: string, role: string) => {
    if (!workspaceId) return;
    const res = await fetchJson(`/api/workspaces/${workspaceId}/members/${userId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
    if (!res.ok) {
      toast.error('Failed to update role', { description: res.error });
      return;
    }
    toast.success('Role updated');
    fetchAll();
  };

  const handleDelete = async () => {
    if (!workspaceId) return;
    // Cascading, permanent — the shared dialog demands the workspace name
    // instead of a native confirm() click (audit Table 7.1).
    const wsName = selectedWs?.name ?? '';
    const ok = await confirmDialog({
      title: 'Delete workspace?',
      description: 'This permanently deletes the workspace and all of its projects, tasks, files and logs for every member.',
      requireTyped: wsName,
      confirmLabel: 'Delete workspace forever',
    });
    if (!ok) return;
    const res = await fetchJson(`/api/workspaces/${workspaceId}`, { method: 'DELETE' });
    if (!res.ok) {
      toast.error('Failed to delete workspace', { description: res.error });
      return;
    }
    toast.success('Workspace deleted');
    router.push('/projects');
  };

  const handleDisconnectStorage = async (slug: string) => {
    // Disconnect deletes the stored OAuth tokens — files stop opening and
    // uploads stop working until reconnected, so it must not be one-click
    // (audit Table 7.1).
    const ok = await confirmDialog({
      title: 'Disconnect cloud storage?',
      description: 'The saved connection and its OAuth tokens are deleted. Existing file references stop opening and new uploads fail until you reconnect an account.',
      confirmLabel: 'Disconnect',
    });
    if (!ok) return;
    try {
      const response = await fetch('/api/storage/connections/' + slug, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? 'Could not disconnect storage');
      toast.success('Storage disconnected');
      fetchAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not disconnect storage');
    }
  };

  // While the workspace list is still loading there is no selection yet;
  // show the page skeleton instead of a false "No workspace selected".
  if (!workspaceId) {
    if (ws.loading) return <TableSkeleton />;
    // People without a workspace (freelancers) still manage their own
    // account here: name, password and sign-in details.
    return (
      <div className={cn('min-h-full bg-background text-foreground', isMobile ? 'pt-[18px]' : 'pt-1')}>
        <div className="mx-auto max-w-[800px] pb-[70px]">
          <h1 className={cn('flex items-center gap-2 font-extrabold', isMobile ? 'mb-5 text-xl' : 'mb-7 text-2xl')}>
            <Settings size={24} className="text-primary" /> Settings
          </h1>
          <AccountSettings />
          {/* Time zone (so dates and nudges follow the person's own clock) and check-ins. */}
          <TimeAndCheckInSettings />
          {/* Sign-in email, two-step sign-in, optional emails, export and delete. */}
          <AccountSecuritySettings />
        </div>
      </div>
    );
  }

  const isOwner = selectedWs?.role === 'OWNER';
  const canManageInvitations = isOwner || selectedWs?.role === 'ADMIN';
  const pendingInvitations = invitations.filter((invitation) => invitation.status === 'PENDING');

  return (
    <div className={cn('min-h-full bg-background text-foreground', isMobile ? 'pt-[18px]' : 'pt-1')}>
      <div className="mx-auto max-w-[800px] pb-[70px]">
        <h1 className={cn('flex items-center gap-2 font-extrabold', isMobile ? 'mb-5 text-xl' : 'mb-7 text-2xl')}>
          <Settings size={24} className="text-primary" /> Settings
        </h1>

        {/* Personal account: profile + password (workspace settings follow). */}
        <AccountSettings />

        {/* Time zone (so dates and nudges follow the person's own clock) and check-ins. */}
        <TimeAndCheckInSettings />

        {/* Sign-in email, two-step sign-in, optional emails, export and delete. */}
        <AccountSecuritySettings />

        {/* Page guides hidden with their × can be brought back here. */}
        <SettingsSection title="Page guides" icon={Lightbulb}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-muted-foreground">Short guides at the top of each page explain what it is for. You can hide them one by one.</p>
            <button
              type="button"
              onClick={() => { showAllPageGuides(); toast.success('Page guides are back on every page'); }}
              className="cursor-pointer rounded-lg border border-border bg-card px-3 py-2 text-[13px] font-semibold text-foreground hover:bg-muted"
            >
              Show all guides
            </button>
          </div>
        </SettingsSection>

        {/* General */}
        <SettingsSection title="General" icon={Building2}>
          <label className={LABEL_CLASSES}>Workspace name</label>
          <div className={cn('mb-4 flex gap-2', isMobile ? 'flex-col' : 'flex-row')}>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              className={cn(INPUT_CLASSES, isMobile && 'w-full')}
              disabled={!isOwner && selectedWs?.role !== 'ADMIN'}
            />
            <button
              onClick={handleRename}
              disabled={saving || !name.trim()}
              className={BTN_PRIMARY_CLASSES}
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
          <div className={META_CLASSES}>Slug: {selectedWs?.slug}</div>
        </SettingsSection>

        {/* Personal connected storage */}
        <SettingsSection title={'Your Connected Storage'} icon={HardDrive}>
          <div className="mb-3 text-xs leading-snug text-muted-foreground">
            Files you upload are saved in your own cloud account. Swifter Manager stores file metadata and encrypted access credentials, not file bytes.
          </div>
          {storageProviders.map(({ provider, slug, label }) => {
            const connection = storageConnections.find((item) => item.provider === provider);
            return (
              <div key={provider} className={cn(ROW_BASE, isMobile ? 'items-start' : 'items-center')}>
                <div className={cn(AVATAR_CLASSES, 'rounded-lg', connection?.status === 'connected' ? 'bg-green' : 'bg-muted-foreground')}>
                  <HardDrive size={15} />
                </div>
                <div className="min-w-0 flex-1 break-all">
                  <div className="text-[13px] font-semibold">{label}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {connection ? connection.providerEmail ?? 'Saved account' : 'Not connected'}
                    {connection && <span className="block text-xs font-semibold">{connection.status === 'connected' ? 'Connected' : connection.status === 'reconnect_required' ? 'Reconnect required' : 'Connection could not be verified'}</span>}
                  </div>
                </div>
                {connection ? (
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={'/api/storage/connections/' + slug + '/authorize?returnTo=%2Fsettings'}
                      className={cn(BTN_PRIMARY_CLASSES, 'no-underline')}
                    >
                      Reconnect / change account
                    </a>
                    <button onClick={() => handleDisconnectStorage(slug)} className={cn(BTN_PRIMARY_CLASSES, 'bg-muted-foreground')}>
                      Disconnect
                    </button>
                  </div>
                ) : (
                  <a href={'/api/storage/connections/' + slug + '/authorize?returnTo=%2Fsettings'} className={cn(BTN_PRIMARY_CLASSES, 'no-underline')}>
                    Connect
                  </a>
                )}
              </div>
            );
          })}
        </SettingsSection>

        {/* Members */}
        <SettingsSection title={loaded ? `Members (${members.length})` : 'Members'} icon={Users}>
          {!loaded ? (
            <div className="text-[13px] text-muted-foreground">Loading members…</div>
          ) : (
            members.map(m => (
              <div key={m.userId} className={cn(ROW_BASE, isMobile ? 'items-start' : 'items-center')}>
                <div
                  style={dataColorStyle(m.user.avatarColor ?? '#C2410C')}
                  className={cn(AVATAR_CLASSES, 'bg-(--data-color)')}
                >
                  {m.user.name?.[0]?.toUpperCase() ?? '?'}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-semibold">{m.user.name ?? m.user.email}</div>
                  <div className="text-[11px] text-muted-foreground">{m.user.email}</div>
                  {m.user.timezone && (
                    <div className="text-[11px] text-muted-foreground">Local time: {describeLocalTime(m.user.timezone)}</div>
                  )}
                </div>
                {m.userId === auth.user?.email ? (
                  <span className={BADGE_MUTED}>You</span>
                ) : m.role === 'OWNER' ? (
                  <span className={BADGE_OWNER}><Crown size={12} className="mr-1 inline" />Owner</span>
                ) : (
                  <>
                    <select
                      value={m.role}
                      onChange={e => handleChangeRole(m.userId, e.target.value)}
                      disabled={!isOwner}
                      className={SELECT_CLASSES}
                    >
                      <option value="ADMIN">Admin</option>
                      <option value="MEMBER">Member</option>
                      <option value="VIEWER">Viewer</option>
                    </select>
                    {isOwner && (
                      <button onClick={() => handleRemoveMember(m.userId)} className={ICON_BTN_CLASSES} title="Remove member">
                        <UserMinus size={14} className="text-red" />
                      </button>
                    )}
                  </>
                )}
              </div>
            ))
          )}
        </SettingsSection>

        {/* Invitations */}
        <SettingsSection title={loaded ? `Pending Invitations (${pendingInvitations.length})` : 'Pending Invitations'} icon={Mail}>
          {/* Invite form */}
          {canManageInvitations && (
            <div className="mb-4 flex flex-wrap gap-2">
              <input
                value={inviteEmail}
                onChange={e => setInviteEmail(e.target.value)}
                placeholder="email@example.com"
                className={cn(INPUT_CLASSES, isMobile && 'w-full')}
                type="email"
              />
              <select value={inviteRole} onChange={e => setInviteRole(e.target.value)} className={SELECT_CLASSES}>
                <option value="ADMIN">Admin</option>
                <option value="MEMBER">Member</option>
                <option value="VIEWER">Viewer</option>
              </select>
              <button onClick={handleInvite} disabled={inviting || !inviteEmail.trim()} className={BTN_PRIMARY_CLASSES}>
                {inviting ? 'Sending…' : <><Send size={14} className="mr-1 inline" />Invite</>}
              </button>
            </div>
          )}
          {pendingInvitations.map(inv => {
            const expired = new Date(inv.expiresAt).getTime() < Date.now();
            const resending = resendingInvitationId === inv.id;
            return (
            <div key={inv.id} className={cn(ROW_BASE, isMobile ? 'items-start' : 'items-center')}>
              <div className={cn(AVATAR_CLASSES, 'bg-border')}><Mail size={14} className="text-muted-foreground" /></div>
              <div className="flex-1">
                <div className="text-[13px] font-semibold">{inv.email}</div>
                <div className="text-[11px] text-muted-foreground">
                  Role: {inv.role} · {expired
                    ? <span className="font-semibold text-red">Expired {formatDate(new Date(inv.expiresAt))}</span>
                    : <>Expires: {formatDate(new Date(inv.expiresAt))}</>}
                </div>
              </div>
              {canManageInvitations && (
                <button
                  onClick={() => handleResendInvitation(inv)}
                  disabled={Boolean(resendingInvitationId)}
                  className={cn('flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[12px] font-semibold text-foreground', resendingInvitationId ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-muted')}
                  title="Email a new invitation link"
                  aria-label={'Resend invitation to ' + inv.email}
                >
                  <RotateCw size={12} className={resending ? 'animate-spin' : undefined} aria-hidden="true" />
                  {resending ? 'Sending…' : 'Resend'}
                </button>
              )}
              {canManageInvitations && (
                <button
                  onClick={() => setInvitationToRevoke(inv)}
                  disabled={revokingInvitationId === inv.id}
                  className={cn(ICON_BTN_CLASSES, revokingInvitationId === inv.id ? 'cursor-not-allowed opacity-50' : 'cursor-pointer')}
                  title="Remove pending invitation"
                  aria-label={'Remove invitation for ' + inv.email}
                >
                  <Trash2 size={14} className="text-red" />
                </button>
              )}
            </div>
            );
          })}
          {loaded && pendingInvitations.length === 0 && (
            <div className="text-[13px] text-muted-foreground">No pending invitations.</div>
          )}
        </SettingsSection>

        {/* Who changed what across the workspace (owners and admins). */}
        {canManageInvitations && <WorkspaceActivityLog workspaceId={workspaceId} />}

        {/* Danger Zone */}
        {isOwner && (
          <SettingsSection title="Danger Zone" icon={Shield} danger>
            <div className={cn(ROW_BASE, isMobile ? 'items-start' : 'items-center')}>
              <div className="flex-1">
                <div className="text-[13px] font-semibold">Delete this workspace</div>
                <div className="text-[11px] text-muted-foreground">Permanently deletes the workspace, all projects, tasks, and members. This cannot be undone.</div>
              </div>
              <button onClick={handleDelete} className={cn(BTN_PRIMARY_CLASSES, 'bg-red')}>
                <Trash2 size={14} className="mr-1 inline" />Delete
              </button>
            </div>
          </SettingsSection>
        )}
      </div>
      {invitationToRevoke && (
        <div role="dialog" aria-modal="true" aria-labelledby="revoke-invitation-title" className="fixed inset-0 z-50 flex items-center justify-center p-5">
          <div onClick={() => !revokingInvitationId && setInvitationToRevoke(null)} className="absolute inset-0 bg-[rgba(31,33,36,0.5)] backdrop-blur-[4px]" />
          <div className={cn('relative w-[min(420px,100%)] rounded-2xl bg-card shadow-[0_20px_40px_rgba(0,0,0,0.15)]', isMobile ? 'p-5' : 'p-6')}>
            <button onClick={() => setInvitationToRevoke(null)} disabled={Boolean(revokingInvitationId)} title="Close" aria-label="Close" className={cn('absolute top-4 right-4 border-0 bg-transparent p-1 text-muted-foreground', revokingInvitationId ? 'cursor-not-allowed' : 'cursor-pointer')}><X size={18} /></button>
            <div className="mb-3.5 flex h-10 w-10 items-center justify-center rounded-btn bg-amber-soft text-amber"><AlertTriangle size={20} /></div>
            <h2 id="revoke-invitation-title" className="mb-2 mr-9 text-lg font-bold text-foreground">Cancel invitation?</h2>
            <p className="mb-[22px] text-[13.5px] leading-snug text-muted-foreground">The pending invitation for <strong className="text-foreground">{invitationToRevoke.email}</strong> will be cancelled. They will not be able to use this invitation link.</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setInvitationToRevoke(null)} disabled={Boolean(revokingInvitationId)} className={cn('rounded-btn border border-border bg-card px-4 py-[9px] text-[13px] font-semibold text-muted-foreground', revokingInvitationId ? 'cursor-not-allowed' : 'cursor-pointer')}>Keep invitation</button>
              <button onClick={confirmRevokeInvitation} disabled={Boolean(revokingInvitationId)} className={cn('rounded-btn border-0 bg-red px-4 py-[9px] text-[13px] font-bold text-white', revokingInvitationId ? 'cursor-wait' : 'cursor-pointer')}>{revokingInvitationId ? 'Cancelling…' : 'Cancel invitation'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
