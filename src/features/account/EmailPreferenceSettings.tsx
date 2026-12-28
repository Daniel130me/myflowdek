'use client';

import { useId, useState } from 'react';
import { toast } from 'sonner';
import { fetchJson } from '@/lib/fetch-json';
import type { AccountSecurity } from './useAccountSecurity';
import { HELP, ROW } from './styles';

type OptionalEmail = 'talent' | 'approvals';

/** The optional emails that have a switch here. Check-ins have their own switch above. */
const OPTIONS: Array<{ key: OptionalEmail; title: string; detail: string }> = [
  { key: 'approvals', title: 'Approval requests', detail: 'An email when someone asks you to approve a task. You still see it in the app.' },
  { key: 'talent', title: 'Talent network updates', detail: 'Emails about invitations, proposals, contracts and payments. You still see them in the app.' },
];

/**
 * Which optional emails arrive. Account and security emails (sign-in links,
 * password resets, invitations) always arrive and have no switch.
 */
export function EmailPreferenceSettings({ account, onChanged }: { account: AccountSecurity; onChanged: () => void }) {
  const baseId = useId();
  const [saving, setSaving] = useState<OptionalEmail | null>(null);

  const toggle = async (key: OptionalEmail, enabled: boolean) => {
    setSaving(key);
    const res = await fetchJson('/api/users/me/email-preferences', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [key]: enabled }),
    });
    setSaving(null);
    if (!res.ok) { toast.error(res.error); return; }
    toast.success(enabled ? 'Emails on' : 'Emails off');
    onChanged();
  };

  return (
    <div className={ROW}>
      <div className="text-[13px] font-semibold text-foreground">Emails</div>
      <p className={`${HELP} mb-2`}>Sign-in, password and invitation emails always arrive. Morning check-in emails follow the check-in switch above.</p>
      {OPTIONS.map((option) => (
        <div key={option.key} className="mt-3 flex items-start gap-3">
          <input
            id={`${baseId}-${option.key}`}
            type="checkbox"
            checked={account.emailPreferences[option.key]}
            disabled={saving !== null}
            onChange={(e) => void toggle(option.key, e.target.checked)}
            className="mt-0.5 h-4 w-4 cursor-pointer accent-primary"
          />
          <label htmlFor={`${baseId}-${option.key}`} className="cursor-pointer text-[13px] text-foreground">
            <span className="font-semibold">{option.title}</span>
            <span className="block text-muted-foreground">{option.detail}</span>
          </label>
        </div>
      ))}
    </div>
  );
}
