'use client';

import React, { useEffect, useId, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { KeyRound, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { fetchJson } from '@/lib/fetch-json';
import { PASSWORD_POLICY_HINT } from '@/lib/password-policy';
import { PROJECT_COLORS } from '@/features/core/model';
import { dataColorStyle } from '@/features/core/model/palette';
import { routes } from '@/shared/navigation/routes';
import { cn } from '@/lib/utils';
import { SettingsSection } from './SettingsSection';

const LABEL = 'mb-1.5 block text-[13px] font-semibold text-foreground';
const INPUT = 'w-full min-w-0 rounded-lg border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary';
const BUTTON = 'cursor-pointer whitespace-nowrap rounded-lg border-0 bg-primary px-4 py-2.5 text-[13px] font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60';
const HINT = 'mt-1.5 text-xs text-muted-foreground';

/**
 * "Your profile" and "Password" sections of Settings. Before these existed
 * there was no way to change your name, role, avatar colour or password
 * after onboarding (only a reset email).
 */
export function AccountSettings() {
  return (
    <>
      <ProfileSection />
      <PasswordSection />
    </>
  );
}

function ProfileSection() {
  const { data: session, update: refreshSession } = useSession();
  const user = session?.user;
  const ids = { name: useId(), jobTitle: useId() };
  const [name, setName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [avatarColor, setAvatarColor] = useState<string>(PROJECT_COLORS[0]);
  const [saving, setSaving] = useState(false);

  // Seed the form once the session is available (and after each save).
  useEffect(() => {
    if (!user) return;
    setName(user.name ?? '');
    setJobTitle(user.jobTitle ?? '');
    if (user.avatarColor) setAvatarColor(user.avatarColor);
  }, [user?.name, user?.jobTitle, user?.avatarColor, user]);

  const unchanged = !!user && name.trim() === (user.name ?? '') && jobTitle.trim() === (user.jobTitle ?? '') && avatarColor === user.avatarColor;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) { toast.error('Name is required'); return; }
    setSaving(true);
    const res = await fetchJson('/api/users/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim(), jobTitle: jobTitle.trim(), avatarColor }),
    });
    setSaving(false);
    if (!res.ok) { toast.error('Could not save your profile', { description: res.error }); return; }
    await refreshSession();
    toast.success('Profile saved');
  };

  return (
    <SettingsSection title="Your profile" icon={UserRound}>
      <form onSubmit={save} className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <div className="flex items-center gap-3">
          <div style={dataColorStyle(avatarColor)} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-(--data-color) text-base font-bold text-white" aria-hidden="true">
            {(name.trim() || '?').split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()}
          </div>
          <div role="group" aria-label="Avatar colour" className="flex flex-wrap gap-1.5">
            {PROJECT_COLORS.map((color, index) => (
              <button
                key={color}
                type="button"
                aria-label={`Avatar colour ${index + 1} of ${PROJECT_COLORS.length}`}
                aria-pressed={avatarColor === color}
                onClick={() => setAvatarColor(color)}
                style={dataColorStyle(color)}
                className={cn('h-6 w-6 cursor-pointer rounded-full border-2 bg-(--data-color)', avatarColor === color ? 'border-foreground' : 'border-transparent')}
              />
            ))}
          </div>
        </div>
        <div>
          <label htmlFor={ids.name} className={LABEL}>Display name</label>
          <input id={ids.name} value={name} onChange={e => setName(e.target.value)} className={INPUT} autoComplete="name" />
        </div>
        <div>
          <label htmlFor={ids.jobTitle} className={LABEL}>Role or job title</label>
          <input id={ids.jobTitle} value={jobTitle} onChange={e => setJobTitle(e.target.value)} className={INPUT} placeholder="e.g. Project Manager" autoComplete="organization-title" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="min-w-0 break-all text-xs text-muted-foreground">Signed in as {user?.email}</span>
          <button type="submit" disabled={saving || unchanged} className={BUTTON}>{saving ? 'Saving…' : 'Save profile'}</button>
        </div>
      </form>
    </SettingsSection>
  );
}

function PasswordSection() {
  const router = useRouter();
  const ids = { current: useId(), next: useId(), confirm: useId(), hint: useId() };
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (newPassword !== confirmPassword) { toast.error('The new passwords do not match'); return; }
    setSaving(true);
    const res = await fetchJson('/api/users/me/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    setSaving(false);
    if (!res.ok) { toast.error('Password not changed', { description: res.error }); return; }
    setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
    // The server signed every session out (this one included).
    toast.success('Password changed. Please sign in again.');
    router.replace(routes.login());
  };

  return (
    <SettingsSection title="Password" icon={KeyRound}>
      <form onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <div>
          <label htmlFor={ids.current} className={LABEL}>Current password</label>
          <input id={ids.current} type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} className={INPUT} autoComplete="current-password" required />
        </div>
        <div>
          <label htmlFor={ids.next} className={LABEL}>New password</label>
          <input id={ids.next} type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} className={INPUT} autoComplete="new-password" aria-describedby={ids.hint} required />
          <p id={ids.hint} className={HINT}>{PASSWORD_POLICY_HINT}</p>
        </div>
        <div>
          <label htmlFor={ids.confirm} className={LABEL}>Confirm new password</label>
          <input id={ids.confirm} type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className={INPUT} autoComplete="new-password" required />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">You will be signed out on all devices.</span>
          <button type="submit" disabled={saving || !currentPassword || !newPassword || !confirmPassword} className={BUTTON}>{saving ? 'Saving…' : 'Change password'}</button>
        </div>
      </form>
    </SettingsSection>
  );
}
