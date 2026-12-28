'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchJson } from '@/lib/fetch-json';

/** What GET /api/users/me/security returns. */
export interface AccountSecurity {
  email: string;
  pendingEmail: string | null;
  hasPassword: boolean;
  googleLinked: boolean;
  twoFactor: { enabled: boolean; enabledAt: string | null; backupCodesLeft: number };
  emailPreferences: { talent: boolean; approvals: boolean; checkIns: boolean };
}

/** Which fields a sensitive action needs, derived from the account. */
export interface IdentityRequirements { password: boolean; code: boolean }

export function identityRequirementsOf(account: AccountSecurity): IdentityRequirements {
  return { password: account.hasPassword, code: account.twoFactor.enabled };
}

/** Loads the account's security state once; `reload` after any change. */
export function useAccountSecurity() {
  const [account, setAccount] = useState<AccountSecurity | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const res = await fetchJson<AccountSecurity>('/api/users/me/security');
    if (res.ok) { setAccount(res.data); setError(null); } else setError(res.error);
  }, []);

  useEffect(() => { void reload(); }, [reload]);
  return { account, error, reload };
}
