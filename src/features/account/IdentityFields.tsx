'use client';

import { useId } from 'react';
import type { IdentityRequirements } from './useAccountSecurity';
import { HELP, INPUT, LABEL } from './styles';

export interface IdentityValues { password: string; code: string }
export const EMPTY_IDENTITY: IdentityValues = { password: '', code: '' };

/** Only the fields that were filled in, for the request body. */
export function identityBody(values: IdentityValues, requires: IdentityRequirements) {
  return {
    ...(requires.password ? { password: values.password } : {}),
    ...(requires.code ? { code: values.code.trim() } : {}),
  };
}

export function identityComplete(values: IdentityValues, requires: IdentityRequirements): boolean {
  return (!requires.password || values.password.length > 0) && (!requires.code || values.code.trim().length > 0);
}

/**
 * Password and/or authenticator code, asked before changes an attacker with
 * a stolen session would want (email, two-step, deletion). An account with
 * neither (Google-only, no two-step) needs nothing extra.
 */
export function IdentityFields({ requires, values, onChange, disabled }: {
  requires: IdentityRequirements;
  values: IdentityValues;
  onChange: (values: IdentityValues) => void;
  disabled?: boolean;
}) {
  const ids = { password: useId(), code: useId() };
  if (!requires.password && !requires.code) return null;
  return (
    <div className="mt-3 grid gap-3">
      {requires.password && (
        <div>
          <label htmlFor={ids.password} className={LABEL}>Your password</label>
          <input
            id={ids.password}
            type="password"
            autoComplete="current-password"
            value={values.password}
            disabled={disabled}
            onChange={(e) => onChange({ ...values, password: e.target.value })}
            className={INPUT}
          />
        </div>
      )}
      {requires.code && (
        <div>
          <label htmlFor={ids.code} className={LABEL}>Code from your authenticator app</label>
          <input
            id={ids.code}
            inputMode="numeric"
            autoComplete="one-time-code"
            value={values.code}
            disabled={disabled}
            onChange={(e) => onChange({ ...values, code: e.target.value })}
            className={INPUT}
          />
          <p className={`${HELP} mt-1 text-xs`}>No phone? A backup code works too.</p>
        </div>
      )}
    </div>
  );
}
