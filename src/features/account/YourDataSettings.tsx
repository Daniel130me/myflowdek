'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { signOut } from 'next-auth/react';
import { toast } from 'sonner';
import { fetchJson } from '@/lib/fetch-json';
import { routes } from '@/shared/navigation/routes';
import { clearOutbox } from '@/features/pwa/outbox';
import { EMPTY_IDENTITY, IdentityFields, identityBody, identityComplete, type IdentityValues } from './IdentityFields';
import { identityRequirementsOf, type AccountSecurity } from './useAccountSecurity';
import { DANGER_BUTTON, HELP, INPUT, LABEL, ROW, SECONDARY_BUTTON } from './styles';

/** Must match DELETE_CONFIRMATION_WORD on the server. */
const CONFIRM_WORD = 'DELETE';

interface DeletionPreview {
  blockers: Array<{ message: string; link: string }>;
  workspacesToDelete: Array<{ id: string; name: string }>;
  projectsToHandOver: Array<{ id: string; name: string; workspaceName: string; newOwnerName: string }>;
}

/** Download a copy of your data, and delete the account. */
export function YourDataSettings({ account }: { account: AccountSecurity }) {
  const confirmId = useId();
  const requires = identityRequirementsOf(account);
  const [preview, setPreview] = useState<DeletionPreview | null>(null);
  const [identity, setIdentity] = useState<IdentityValues>(EMPTY_IDENTITY);
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);

  const openDeletion = async () => {
    setBusy(true);
    const res = await fetchJson<DeletionPreview>('/api/users/me/deletion');
    setBusy(false);
    if (!res.ok) { toast.error(res.error); return; }
    setPreview(res.data);
  };

  const closeDeletion = () => { setPreview(null); setIdentity(EMPTY_IDENTITY); setConfirmText(''); };

  const deleteForever = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const res = await fetchJson('/api/users/me/deletion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: confirmText.trim(), ...identityBody(identity, requires) }),
    });
    if (!res.ok) { setBusy(false); toast.error(res.error); return; }
    // The session is already invalid on the server; this clears the cookie and leaves.
    await clearOutbox();
    await signOut({ callbackUrl: routes.home() });
  };

  const blocked = (preview?.blockers.length ?? 0) > 0;

  return (
    <>
      <div className={ROW}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold text-foreground">Download your data</div>
            <p className={HELP}>A file with your account, work, comments, time and Talent details, readable by other apps (JSON).</p>
          </div>
          {/* A plain link: the browser downloads the file with the session cookie. */}
          <a href="/api/users/me/export" download className={`${SECONDARY_BUTTON} inline-flex items-center no-underline`}>Download</a>
        </div>
      </div>

      <div className={ROW}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold text-red">Delete your account</div>
            <p className={HELP}>Removes your account and personal details. Work you did in shared projects stays for your team, shown as &ldquo;Deleted user&rdquo;.</p>
          </div>
          {!preview && <button type="button" onClick={openDeletion} disabled={busy} className={SECONDARY_BUTTON}>Delete account…</button>}
        </div>

        {preview && (
          <form onSubmit={deleteForever} className="mt-4 rounded-lg border border-[#FECACA] p-4">
            {blocked ? (
              <>
                <div className="text-[13px] font-semibold text-foreground">Settle these first</div>
                <ul className="mt-2 mb-0 grid gap-1.5 pl-5 text-[13px] text-foreground">
                  {preview.blockers.map((blocker) => (
                    <li key={blocker.message}>{blocker.message} <Link href={blocker.link} className="font-semibold text-primary">Open</Link></li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                {preview.workspacesToDelete.length > 0 && (
                  <p className="mb-2 text-[13px] text-foreground">
                    These workspaces only have you in them and will be deleted with everything in them: <strong>{preview.workspacesToDelete.map((ws) => ws.name).join(', ')}</strong>.
                  </p>
                )}
                {preview.projectsToHandOver.length > 0 && (
                  <p className="mb-2 text-[13px] text-foreground">
                    Projects you own in other workspaces pass to that workspace&apos;s owner: {preview.projectsToHandOver.map((p) => `${p.name} (to ${p.newOwnerName})`).join(', ')}.
                  </p>
                )}
                <p className={`${HELP} mb-1`}>This can&apos;t be undone.</p>
                <IdentityFields requires={requires} values={identity} onChange={setIdentity} disabled={busy} />
                <label htmlFor={confirmId} className={`${LABEL} mt-3`}>Type {CONFIRM_WORD} to confirm</label>
                <input id={confirmId} autoComplete="off" value={confirmText} disabled={busy} onChange={(e) => setConfirmText(e.target.value)} className={INPUT} />
              </>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {!blocked && (
                <button type="submit" disabled={busy || confirmText.trim() !== CONFIRM_WORD || !identityComplete(identity, requires)} className={DANGER_BUTTON}>
                  {busy ? 'Deleting…' : 'Delete my account'}
                </button>
              )}
              <button type="button" onClick={closeDeletion} disabled={busy} className={SECONDARY_BUTTON}>{blocked ? 'Close' : 'Cancel'}</button>
            </div>
          </form>
        )}
      </div>
    </>
  );
}
