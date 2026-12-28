'use client';

import { useId, useState } from 'react';
import { toast } from 'sonner';
import { fetchJson } from '@/lib/fetch-json';
import { EMPTY_IDENTITY, IdentityFields, identityBody, identityComplete, type IdentityValues } from './IdentityFields';
import { identityRequirementsOf, type AccountSecurity } from './useAccountSecurity';
import { HELP, INPUT, LABEL, PRIMARY_BUTTON, ROW, SECONDARY_BUTTON } from './styles';

/**
 * Change the sign-in email. The new address gets a link and only changes
 * once it's opened, so a typo can't lock the person out; the old address is
 * told, so a hijacker can't change it quietly.
 */
export function EmailChangeSettings({ account, onChanged }: { account: AccountSecurity; onChanged: () => void }) {
  const emailId = useId();
  const requires = identityRequirementsOf(account);
  const [open, setOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [identity, setIdentity] = useState<IdentityValues>(EMPTY_IDENTITY);
  const [busy, setBusy] = useState(false);

  const reset = () => { setOpen(false); setNewEmail(''); setIdentity(EMPTY_IDENTITY); };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const res = await fetchJson('/api/users/me/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newEmail: newEmail.trim(), ...identityBody(identity, requires) }),
    });
    setBusy(false);
    if (!res.ok) { toast.error(res.error); return; }
    toast.success(`Check ${newEmail.trim()} for a link to confirm the change.`);
    reset();
    onChanged();
  };

  const cancelPending = async () => {
    setBusy(true);
    const res = await fetchJson('/api/users/me/email', { method: 'DELETE' });
    setBusy(false);
    if (!res.ok) { toast.error(res.error); return; }
    toast.success('Email change cancelled');
    onChanged();
  };

  return (
    <div className={ROW}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-foreground">Sign-in email</div>
          <div className="break-all text-sm text-foreground">{account.email}</div>
          {account.pendingEmail && (
            <p className={`${HELP} mt-1`}>
              Waiting for you to confirm <strong className="break-all text-foreground">{account.pendingEmail}</strong> from that inbox. The link works for a day.
            </p>
          )}
        </div>
        {account.pendingEmail ? (
          <button type="button" onClick={cancelPending} disabled={busy} className={SECONDARY_BUTTON}>Cancel change</button>
        ) : !open && (
          <button type="button" onClick={() => setOpen(true)} className={SECONDARY_BUTTON}>Change email</button>
        )}
      </div>

      {open && !account.pendingEmail && (
        <form onSubmit={submit} className="mt-3">
          <label htmlFor={emailId} className={LABEL}>New email</label>
          <input id={emailId} type="email" autoComplete="email" required value={newEmail} disabled={busy} onChange={(e) => setNewEmail(e.target.value)} className={INPUT} />
          {account.googleLinked && <p className={`${HELP} mt-1 text-xs`}>Google sign-in stays linked to this account after the change.</p>}
          <IdentityFields requires={requires} values={identity} onChange={setIdentity} disabled={busy} />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="submit" disabled={busy || !newEmail.trim() || !identityComplete(identity, requires)} className={PRIMARY_BUTTON}>
              {busy ? 'Sending…' : 'Send confirmation link'}
            </button>
            <button type="button" onClick={reset} disabled={busy} className={SECONDARY_BUTTON}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
