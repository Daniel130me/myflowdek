'use client';

import { useId, useState } from 'react';
import { toast } from 'sonner';
import { fetchJson } from '@/lib/fetch-json';
import { EMPTY_IDENTITY, IdentityFields, identityBody, identityComplete, type IdentityValues } from './IdentityFields';
import { identityRequirementsOf, type AccountSecurity } from './useAccountSecurity';
import { HELP, INPUT, LABEL, PRIMARY_BUTTON, ROW, SECONDARY_BUTTON } from './styles';

interface SetupData { secret: string; qrSvg: string }
type Mode = 'idle' | 'setup' | 'disable' | 'regenerate';

/**
 * Two-step sign-in with an authenticator app.
 *
 * Setup: scan the QR code (or type the key), enter one code to prove it
 * works, then the backup codes are shown once. Turning it off or making new
 * backup codes asks for the password and a current code first.
 */
export function TwoFactorSettings({ account, onChanged }: { account: AccountSecurity; onChanged: () => void }) {
  const codeId = useId();
  const [mode, setMode] = useState<Mode>('idle');
  const [setup, setSetup] = useState<SetupData | null>(null);
  const [code, setCode] = useState('');
  const [identity, setIdentity] = useState<IdentityValues>(EMPTY_IDENTITY);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const { enabled, backupCodesLeft } = account.twoFactor;
  const requires = identityRequirementsOf(account);

  const reset = () => { setMode('idle'); setSetup(null); setCode(''); setIdentity(EMPTY_IDENTITY); };

  async function post<T>(path: string, body?: unknown) {
    setBusy(true);
    const res = await fetchJson<T>(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    setBusy(false);
    if (!res.ok) toast.error(res.error);
    return res.ok ? res.data : null;
  }

  const startSetup = async () => {
    const data = await post<SetupData>('/api/users/me/two-factor/setup');
    if (data) { setSetup(data); setMode('setup'); }
  };

  const confirmSetup = async (event: React.FormEvent) => {
    event.preventDefault();
    const data = await post<{ backupCodes: string[] }>('/api/users/me/two-factor/enable', { code: code.trim() });
    if (!data) return;
    reset();
    setBackupCodes(data.backupCodes);
    toast.success('Two-step sign-in is on');
    onChanged();
  };

  const confirmWithIdentity = async (event: React.FormEvent) => {
    event.preventDefault();
    if (mode === 'disable') {
      if (!(await post('/api/users/me/two-factor/disable', identityBody(identity, requires)))) return;
      toast.success('Two-step sign-in is off');
    } else {
      const data = await post<{ backupCodes: string[] }>('/api/users/me/two-factor/backup-codes', identityBody(identity, requires));
      if (!data) return;
      setBackupCodes(data.backupCodes);
      toast.success('New backup codes made. The old ones no longer work.');
    }
    reset();
    onChanged();
  };

  return (
    <div className={ROW}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-foreground">Two-step sign-in {enabled ? <span className="ml-1 rounded-md bg-green-soft px-2 py-0.5 text-[11px] text-green">On</span> : null}</div>
          <p className={HELP}>
            {enabled
              ? `Signing in with your password also asks for a code from your authenticator app. ${backupCodesLeft} backup ${backupCodesLeft === 1 ? 'code' : 'codes'} left.`
              : 'Ask for a code from an authenticator app (such as Google Authenticator or 1Password) as well as your password.'}
          </p>
          {enabled && account.googleLinked && <p className={`${HELP} mt-1 text-xs`}>Signing in with Google uses Google&apos;s own checks instead.</p>}
        </div>
        {mode === 'idle' && (enabled ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setMode('regenerate')} className={SECONDARY_BUTTON}>New backup codes</button>
            <button type="button" onClick={() => setMode('disable')} className={SECONDARY_BUTTON}>Turn off</button>
          </div>
        ) : (
          <button type="button" onClick={startSetup} disabled={busy} className={PRIMARY_BUTTON}>{busy ? 'Starting…' : 'Turn on'}</button>
        ))}
      </div>

      {mode === 'setup' && setup && (
        <form onSubmit={confirmSetup} className="mt-4">
          <ol className="m-0 grid list-decimal gap-3 pl-5 text-[13px] text-foreground">
            <li>
              Scan this code with your authenticator app.
              {/* The SVG is made on our server from our own data; shown as an image so it can't run anything. */}
              <img
                src={`data:image/svg+xml;utf8,${encodeURIComponent(setup.qrSvg)}`}
                alt="QR code for your authenticator app"
                width={176}
                height={176}
                className="mt-2 block rounded-lg border border-border bg-white p-2"
              />
              <span className={`${HELP} mt-2 block`}>Can&apos;t scan? Enter this key in the app:</span>
              <code className="mt-1 block break-all rounded-md bg-muted px-2 py-1.5 font-mono text-[13px] tracking-wider">{setup.secret.match(/.{1,4}/g)?.join(' ')}</code>
            </li>
            <li>
              <label htmlFor={codeId} className={LABEL}>Enter the 6-digit code it shows</label>
              <input id={codeId} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} disabled={busy} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className={`${INPUT} max-w-[200px] font-mono tracking-[0.3em]`} />
            </li>
          </ol>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="submit" disabled={busy || code.length !== 6} className={PRIMARY_BUTTON}>{busy ? 'Checking…' : 'Turn on two-step sign-in'}</button>
            <button type="button" onClick={reset} disabled={busy} className={SECONDARY_BUTTON}>Cancel</button>
          </div>
        </form>
      )}

      {(mode === 'disable' || mode === 'regenerate') && (
        <form onSubmit={confirmWithIdentity} className="mt-2">
          <p className={HELP}>{mode === 'disable' ? 'Confirm it\'s you to turn two-step sign-in off.' : 'Confirm it\'s you. Your current backup codes will stop working.'}</p>
          <IdentityFields requires={requires} values={identity} onChange={setIdentity} disabled={busy} />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="submit" disabled={busy || !identityComplete(identity, requires)} className={PRIMARY_BUTTON}>
              {mode === 'disable' ? 'Turn off' : 'Make new codes'}
            </button>
            <button type="button" onClick={reset} disabled={busy} className={SECONDARY_BUTTON}>Cancel</button>
          </div>
        </form>
      )}

      {backupCodes && (
        <div role="status" className="mt-4 rounded-lg border border-amber bg-amber-soft p-4">
          <div className="text-[13px] font-semibold text-foreground">Save your backup codes now</div>
          <p className={`${HELP} mb-3`}>Each one works once if you lose your phone. You won&apos;t see them again.</p>
          <ul className="m-0 grid list-none grid-cols-2 gap-1.5 p-0 font-mono text-sm text-foreground">
            {backupCodes.map((backupCode) => <li key={backupCode}>{backupCode}</li>)}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigator.clipboard.writeText(backupCodes.join('\n')).then(() => toast.success('Copied'), () => toast.error('Copy did not work. Write them down instead.'))}
              className={SECONDARY_BUTTON}
            >
              Copy codes
            </button>
            <button type="button" onClick={() => setBackupCodes(null)} className={PRIMARY_BUTTON}>I&apos;ve saved them</button>
          </div>
        </div>
      )}
    </div>
  );
}
