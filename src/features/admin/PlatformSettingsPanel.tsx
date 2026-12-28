'use client';

import { useCallback, useEffect, useState } from 'react';
import { Settings } from 'lucide-react';
import { useConfirmDialog } from '@/features/core/components/ui';
import { readApiMessage } from '@/features/talent/types';
import { formatDateTime } from '@/shared/utils/format';

/** One setting as GET /api/admin/settings returns it (see PlatformSettingView). */
interface SettingView {
  key: string;
  label: string;
  group: 'payments' | 'signIn' | 'support';
  input: 'number' | 'text' | 'secret' | 'provider';
  secret: boolean;
  source: 'admin' | 'server' | 'default' | 'unset';
  serverVariable: string | null;
  pairedWith: string | null;
  savedButUnused: boolean;
  value: string | number | null;
  hint: string | null;
  unreadable: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

/** Provider choices on the form; the empty value means "use the server's setting". */
const PROVIDER_OPTIONS = [
  { value: '', label: 'Use the server setting' },
  { value: 'FLUTTERWAVE', label: 'Flutterwave' },
  { value: 'PAYSTACK', label: 'Paystack' },
] as const;

/** Sections of the form, in order, with a line on what each is for. */
const GROUPS: Array<{ id: SettingView['group']; title: string; help: (origin: string) => string }> = [
  {
    id: 'payments',
    title: 'Payments and fees',
    help: () => 'Escrow payments and payouts for the Talent network.',
  },
  {
    id: 'signIn',
    title: 'Sign in with Google',
    help: (origin) =>
      `With nothing saved here, sign-in uses the Google Drive client from the server settings, so the same keys work for both. That client needs this authorized redirect URI in Google Cloud Console: ${origin}/api/auth/callback/google. To use a different client, save both its ID and secret here.`,
  },
  {
    id: 'support',
    title: 'Support',
    help: () =>
      'Shown on the contact page and in the privacy policy. Contact messages, feedback and error alerts are emailed here. With none set, alerts go to the super admins and the contact page shows only its form.',
  },
];

/** Where a value comes from, in words. */
const SOURCE_LABEL: Record<SettingView['source'], string> = {
  admin: 'Set on this page',
  server: 'From the server settings',
  default: 'Built-in default',
  unset: 'Not set',
};

/**
 * Platform settings for admins: payments and fees, and Google sign-in.
 * Secrets are typed into password fields, sent once, stored encrypted, and
 * only ever shown again as their last few characters.
 */
export function PlatformSettingsPanel({ cardClassName }: { cardClassName: string }) {
  const confirmDialog = useConfirmDialog();
  const [settings, setSettings] = useState<SettingView[] | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  // This site's address, for the redirect URI in the Google help text (read in the browser only).
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);

  const applyLoaded = useCallback((loaded: SettingView[]) => {
    setSettings(loaded);
    // Ordinary settings start as their current value; secrets start empty.
    setDraft(Object.fromEntries(loaded.map((setting) => [
      setting.key,
      setting.secret || setting.source !== 'admin' ? '' : String(setting.value ?? ''),
    ])));
  }, []);

  useEffect(() => {
    (async () => {
      const res = await fetch('/api/admin/settings');
      if (res.ok) applyLoaded((await res.json()).settings);
      else setMessage({ tone: 'error', text: await readApiMessage(res) });
    })();
  }, [applyLoaded]);

  const send = async (patch: Record<string, string | null>, success: string) => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error(await readApiMessage(res));
      applyLoaded((await res.json()).settings);
      setMessage({ tone: 'success', text: success });
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'The settings were not saved.' });
    } finally {
      setSaving(false);
    }
  };

  /** Only fields the admin actually changed are sent. */
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!settings) return;
    const patch: Record<string, string | null> = {};
    for (const setting of settings) {
      const typed = (draft[setting.key] ?? '').trim();
      if (setting.secret) {
        // An empty secret field means "keep the current key".
        if (typed) patch[setting.key] = typed;
      } else {
        // Clearing an ordinary field goes back to the server setting.
        const current = setting.source === 'admin' ? String(setting.value) : '';
        if (typed !== current) patch[setting.key] = typed || null;
      }
    }
    if (Object.keys(patch).length === 0) {
      setMessage({ tone: 'error', text: 'Nothing has changed.' });
      return;
    }
    await send(patch, 'Saved. The new settings apply within a minute.');
  };

  const revert = async (setting: SettingView) => {
    const label = setting.label.toLowerCase();
    if (!(await confirmDialog(setting.savedButUnused
      ? { title: `Remove the ${label} saved here?`, description: 'It is not in use, so nothing changes for sign-in.', confirmLabel: 'Remove' }
      : { title: `Stop using the ${label} saved here?`, description: 'The server setting will be used instead, if there is one.', confirmLabel: 'Use server setting' }
    ))) return;
    await send({ [setting.key]: null }, setting.savedButUnused ? `The saved ${label} was removed.` : `${setting.label} now comes from the server settings.`);
  };

  const labelOf = (key: string | null) => settings?.find((candidate) => candidate.key === key)?.label.toLowerCase() ?? 'other value';

  const describe = (setting: SettingView) => {
    if (setting.unreadable) return 'The saved value can no longer be read; using the server setting. Save it again.';
    // Name the server variable, so it's clear which existing key is in use (e.g. the Drive client).
    const where = setting.source === 'server' && setting.serverVariable
      ? `From the server setting ${setting.serverVariable}`
      : SOURCE_LABEL[setting.source];
    const shown = setting.secret ? setting.hint : setting.value != null ? String(setting.value) : null;
    const who = setting.source === 'admin' && setting.updatedAt
      ? ` · changed ${formatDateTime(new Date(setting.updatedAt))}${setting.updatedBy ? ` by ${setting.updatedBy}` : ''}`
      : '';
    // A half-saved pair is ignored rather than mixed with a server value.
    const unused = setting.savedButUnused
      ? ` · the value saved here is not used until the ${labelOf(setting.pairedWith)} is saved here too`
      : '';
    return `${where}${shown ? `: ${shown}` : ''}${who}${unused}`;
  };

  return (
    <div className={cardClassName}>
      <h2 className="mb-1 flex items-center gap-2 text-base font-bold">
        <Settings size={16} /> Platform settings
      </h2>
      <p className="mb-4 text-[12px] text-ink-faint">
        Values saved here replace the server settings. Keys are stored encrypted and never shown again in full.
      </p>

      {message && (
        <p role="status" className={message.tone === 'error' ? 'mb-3 text-[13px] text-red' : 'mb-3 text-[13px] text-green'}>
          {message.text}
        </p>
      )}

      {settings === null ? (
        <p className="text-[13px] text-ink-faint">Loading settings…</p>
      ) : (
        <form onSubmit={save} className="space-y-4" autoComplete="off">
          {GROUPS.map((group) => (
            <fieldset key={group.id} className="m-0 space-y-4 border-0 p-0">
              <legend className="mb-1 p-0 text-[14px] font-bold">{group.title}</legend>
              <p className="text-[12px] text-ink-faint">{group.help(origin)}</p>
              {settings.filter((setting) => setting.group === group.id).map((setting) => (
                <div key={setting.key}>
                  <label htmlFor={`setting-${setting.key}`} className="block text-[13px] font-semibold">
                    {setting.label}
                  </label>
                  <SettingField
                    setting={setting}
                    value={draft[setting.key] ?? ''}
                    onChange={(value) => setDraft((current) => ({ ...current, [setting.key]: value }))}
                  />
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-ink-faint">
                    <span>{describe(setting)}</span>
                    {(setting.source === 'admin' || setting.savedButUnused) && (
                      <button type="button" className="underline" disabled={saving} onClick={() => revert(setting)}>
                        {setting.savedButUnused ? 'Remove saved value' : 'Use server setting'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </fieldset>
          ))}
          <button
            type="submit"
            disabled={saving}
            className="rounded-btn bg-primary px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </form>
      )}
    </div>
  );
}

const FIELD_CLASSES = 'mt-1 w-full rounded-md border border-border bg-background p-2 text-[13px]';

/** The input for one setting, by its kind. */
function SettingField({ setting, value, onChange }: { setting: SettingView; value: string; onChange: (value: string) => void }) {
  const id = `setting-${setting.key}`;
  if (setting.input === 'provider') {
    return (
      <select id={id} className={FIELD_CLASSES} value={value} onChange={(event) => onChange(event.target.value)}>
        {PROVIDER_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    );
  }
  const secret = setting.input === 'secret';
  return (
    <input
      id={id}
      className={FIELD_CLASSES}
      type={secret ? 'password' : setting.input === 'number' ? 'number' : 'text'}
      inputMode={setting.input === 'number' ? 'decimal' : undefined}
      step={setting.input === 'number' ? 'any' : undefined}
      autoComplete={secret ? 'new-password' : 'off'}
      spellCheck={false}
      placeholder={secret ? 'Paste a new value to replace it' : 'Leave empty to use the server setting'}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
