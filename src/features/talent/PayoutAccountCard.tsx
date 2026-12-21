'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { CheckCircle2, Landmark } from 'lucide-react';

import styles from './talent.module.css';
import { readApiMessage } from './types';

/** A bank as the payment provider lists it. */
interface PayoutBank {
  code: string;
  name: string;
}

/** The saved payout account, as GET/POST /api/talent/payments/account return it. */
interface PayoutAccount {
  bankName: string;
  accountNumberMasked: string;
}

/** Nigerian bank account numbers (NUBAN) are always ten digits. */
const ACCOUNT_NUMBER_LENGTH = 10;

interface PayoutAccountCardProps {
  /** Heading level text; the guided setup supplies its own heading. */
  title?: string;
  /** Called after a successful save, e.g. to move the guided setup on. */
  onSaved?: (account: PayoutAccount) => void;
}

/**
 * Where a professional is paid. Lives in the profile (and the guided setup),
 * so bank details can be added before any contract exists.
 *
 * The bank comes from the provider's own list (no bank codes to look up), and
 * the provider confirms the account with the bank on save; the confirmed
 * account holder's name is shown so the person can check it is theirs.
 */
export function PayoutAccountCard({ title = 'Where you get paid', onSaved }: PayoutAccountCardProps) {
  const fieldId = useId();
  const [account, setAccount] = useState<PayoutAccount | null>(null);
  const [loadingAccount, setLoadingAccount] = useState(true);
  const [editing, setEditing] = useState(false);
  const [banks, setBanks] = useState<PayoutBank[] | null>(null);
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedName, setConfirmedName] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/talent/payments/account')
      .then(async (response) => (response.ok ? response.json() : { account: null }))
      .then((body) => {
        if (!active) return;
        setAccount(body.account ?? null);
        setEditing(!body.account);
      })
      .catch(() => { if (active) setEditing(true); })
      .finally(() => { if (active) setLoadingAccount(false); });
    return () => { active = false; };
  }, []);

  // The bank list is only fetched when the form is actually shown.
  const loadBanks = useCallback(async () => {
    setError(null);
    try {
      const response = await fetch('/api/talent/payments/banks');
      if (!response.ok) throw new Error(await readApiMessage(response));
      const body = await response.json();
      setBanks(body.banks ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn't load the list of banks.");
    }
  }, []);

  useEffect(() => {
    if (editing && banks === null) void loadBanks();
  }, [editing, banks, loadBanks]);

  const accountNumberValid = new RegExp(`^\\d{${ACCOUNT_NUMBER_LENGTH}}$`).test(accountNumber);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!bankCode || !accountNumberValid) {
      setError(`Choose your bank and enter your ${ACCOUNT_NUMBER_LENGTH}-digit account number.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await fetch('/api/talent/payments/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bankCode, accountNumber }),
      });
      if (!response.ok) throw new Error(await readApiMessage(response));
      const body = await response.json();
      setAccount(body.account);
      setConfirmedName(body.account?.accountName ?? null);
      setEditing(false);
      setAccountNumber('');
      onSaved?.(body.account);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn't save your bank details.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={styles.editorSection} aria-labelledby={`${fieldId}-title`}>
      <h2 id={`${fieldId}-title`}>{title}</h2>
      <p>Clients pay into protected holding first. When they approve your work, the money is sent to this account.</p>

      {loadingAccount ? (
        <p className={styles.hint}>Loading your bank details…</p>
      ) : !editing && account ? (
        <div className={styles.payoutSummary}>
          <Landmark size={18} aria-hidden="true" />
          <div>
            <strong>{account.bankName} {account.accountNumberMasked}</strong>
            {confirmedName && (
              <span className={styles.payoutConfirmed}>
                <CheckCircle2 size={14} aria-hidden="true" /> The bank confirmed this account belongs to {confirmedName}.
              </span>
            )}
          </div>
          <button type="button" className={styles.secondaryButton} onClick={() => { setEditing(true); setConfirmedName(null); }}>
            Change
          </button>
        </div>
      ) : (
        <form className={styles.fieldGrid} onSubmit={save} noValidate>
          <div className={styles.field}>
            <label htmlFor={`${fieldId}-bank`}>Bank</label>
            <select
              id={`${fieldId}-bank`}
              value={bankCode}
              onChange={(event) => setBankCode(event.target.value)}
              disabled={!banks || banks.length === 0}
            >
              <option value="">{banks ? 'Choose your bank' : 'Loading banks…'}</option>
              {banks?.map((bank) => <option value={bank.code} key={bank.code}>{bank.name}</option>)}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor={`${fieldId}-account`}>Account number</label>
            <input
              id={`${fieldId}-account`}
              inputMode="numeric"
              autoComplete="off"
              maxLength={ACCOUNT_NUMBER_LENGTH}
              value={accountNumber}
              // Keep digits only, so pasted numbers with spaces still work.
              onChange={(event) => setAccountNumber(event.target.value.replace(/\D/g, '').slice(0, ACCOUNT_NUMBER_LENGTH))}
              placeholder="0123456789"
            />
          </div>
          {error && <div className={`${styles.error} ${styles.fieldFull}`} role="alert">{error}</div>}
          <div className={`${styles.actions} ${styles.fieldFull}`}>
            <button type="submit" className={styles.primaryButton} disabled={saving || !bankCode || !accountNumberValid}>
              {saving ? 'Checking with your bank…' : 'Save bank details'}
            </button>
            {account && (
              <button type="button" className={styles.textButton} onClick={() => { setEditing(false); setError(null); }}>
                Cancel
              </button>
            )}
            {banks === null && error && (
              <button type="button" className={styles.textButton} onClick={() => void loadBanks()}>
                Try loading banks again
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
