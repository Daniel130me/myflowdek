'use client';

import { ShieldCheck } from 'lucide-react';
import { SettingsSection } from '@/features/core/components/settings/SettingsSection';
import { useAccountSecurity } from './useAccountSecurity';
import { EmailChangeSettings } from './EmailChangeSettings';
import { TwoFactorSettings } from './TwoFactorSettings';
import { EmailPreferenceSettings } from './EmailPreferenceSettings';
import { YourDataSettings } from './YourDataSettings';

/** Settings → Account and security: email, two-step, emails, your data. */
export function AccountSecuritySettings() {
  const { account, error, reload } = useAccountSecurity();
  return (
    <SettingsSection title="Account and security" icon={ShieldCheck}>
      {!account ? (
        <p className="text-[13px] text-muted-foreground">{error ?? 'Loading…'}</p>
      ) : (
        <>
          <EmailChangeSettings account={account} onChanged={reload} />
          <TwoFactorSettings account={account} onChanged={reload} />
          <EmailPreferenceSettings account={account} onChanged={reload} />
          <YourDataSettings account={account} />
        </>
      )}
    </SettingsSection>
  );
}
