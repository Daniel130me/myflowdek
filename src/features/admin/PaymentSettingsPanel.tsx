'use client';

import { useCallback, useEffect, useState } from 'react';
import { CreditCard } from 'lucide-react';
import { useConfirmDialog } from '@/features/core/components/ui';
import { readApiMessage } from '@/features/talent/types';
import { formatDateTime } from '@/shared/utils/format';

/** One setting as GET /api/admin/settings returns it (see PlatformSettingView). */
interface SettingView {
  key: string;
  label: string;
  secret: boolean;
  source: 'admin' | 'server' | 'default' | 'unset';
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

/** Where a value comes from, in words. */
const SOURCE_LABEL: Record<SettingView['source'], string> = {
  admin: 'Set on this page',
  server: 'From the server settings',
  default: 'Built-in default',
  unset: 'Not set',
};

/**
 * Payment and fee settings for platform admins. Keys are typed into
 * password fields, sent once, stored encrypted, and only ever shown again
 * as their last few characters.
 */
export function PaymentSettingsPanel({ cardClassName }: { cardClassName: string }) {
  const confirmDialog = useConfirmDialog();
  const [settings, setSettings] = useState<SettingView[] | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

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
    await send(patch, 'Saved. New payments use these settings within a minute.');
  };

  const revert = async (setting: SettingView) => {
    if (!(await confirmDialog({
      title: `Stop using the ${setting.label.toLowerCase()} saved here?`,
      description: 'The server setting will be used instead, if there is one.',
      confirmLabel: 'Use server setting',
    }))) return;
    await send({ [setting.key]: null }, `${setting.label} now comes from the server settings.`);
  };

  const describe = (setting: SettingView) => {
    if (setting.unreadable) return 'The saved value can no longer be read; using the server setting. Save it again.';
    const where = SOURCE_LABEL[setting.source];
    const shown = setting.secret ? setting.hint : setting.value != null ? String(setting.value) : null;
    const who = setting.source === 'admin' && setting.updatedAt
      ? ` · changed ${formatDateTime(new Date(setting.updatedAt))}${setting.updatedBy ? ` by ${setting.updatedBy}` : ''}`
      : '';
    return `${where}${shown ? `: ${shown}` : ''}${who}`;
  };

  return (
    <div className={cardClassName}>
      <h2 className="mb-1 flex items-center gap-2 text-base font-bold">
        <CreditCard size={16} /> Payments and fees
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
          {settings.map((setting) => (
            <div key={setting.key}>
              <label htmlFor={`setting-${setting.key}`} className="block text-[13px] font-semibold">
                {setting.label}
              </label>
              {setting.key === 'paymentProvider' ? (
                <select
                  id={`setting-${setting.key}`}
                  className="mt-1 w-full rounded-md border border-border bg-background p-2 text-[13px]"
                  value={draft[setting.key] ?? ''}
                  onChange={(event) => setDraft((current) => ({ ...current, [setting.key]: event.target.value }))}
                >
                  {PROVIDER_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              ) : (
                <input
                  id={`setting-${setting.key}`}
                  className="mt-1 w-full rounded-md border border-border bg-background p-2 text-[13px]"
                  type={setting.secret ? 'password' : 'number'}
                  inputMode={setting.secret ? undefined : 'decimal'}
                  step={setting.secret ? undefined : 'any'}
                  autoComplete={setting.secret ? 'new-password' : 'off'}
                  placeholder={setting.secret ? 'Paste a new value to replace it' : 'Leave empty to use the server setting'}
                  value={draft[setting.key] ?? ''}
                  onChange={(event) => setDraft((current) => ({ ...current, [setting.key]: event.target.value }))}
                />
              )}
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-ink-faint">
                <span>{describe(setting)}</span>
                {setting.source === 'admin' && (
                  <button type="button" className="underline" disabled={saving} onClick={() => revert(setting)}>
                    Use server setting
                  </button>
                )}
              </div>
            </div>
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
