'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Sparkles } from 'lucide-react';

import { cn } from '@/lib/utils';
import { PAYMENT_CURRENCIES } from '@/shared/payments/currency';
import styles from '../talent.module.css';
import setupStyles from './freelancer-setup.module.css';
import { PayoutAccountCard } from '../PayoutAccountCard';
import { humanizeEnum } from '../profile-readiness';
import {
  AVAILABILITY_STATUSES,
  DEFAULT_SKILL_PROFICIENCY,
  MAX_PROFILE_ROLES,
  MAX_PROFILE_SKILLS,
  MIN_PUBLISHABLE_BIO_LENGTH,
  RATE_TYPES,
  REMOTE_PREFERENCES,
  deviceTimezone,
  groupSkillsByCategory,
  numberOrNull,
  profileFormCurrency,
  rateTypeNeedsAmounts,
} from '../profile-form';
import type {
  AvailabilityStatus,
  ProfessionalProfile,
  ProfessionalRoleOption,
  RateType,
  RemotePreference,
  SkillOption,
} from '../types';
import { readApiMessage } from '../types';

/** The three steps, in order. Payout is optional and can be skipped. */
const STEPS = [
  { id: 'about', title: 'Tell clients who you are', intro: 'This is the top of your profile.' },
  { id: 'skills', title: 'Your skills and rate', intro: 'Clients search by these. You can change them any time.' },
  { id: 'payout', title: 'Where should we pay you?', intro: "Add it now so you're ready when your first client pays. You can skip this." },
] as const;
type StepIndex = 0 | 1 | 2;
const LAST_STEP: StepIndex = 2;

interface SetupForm {
  professionalTitle: string;
  bio: string;
  yearsOfExperience: string;
  location: string;
  timezone: string;
  remotePreference: RemotePreference | '';
  roleIds: string[];
  skillIds: string[];
  rateType: RateType | '';
  minimumRate: string;
  maximumRate: string;
  currency: string;
  availabilityStatus: AvailabilityStatus;
}

/** New freelancers are looking for work, so "available now" is the natural default. */
const DEFAULT_AVAILABILITY: AvailabilityStatus = 'AVAILABLE_NOW';

function formFromProfile(profile: ProfessionalProfile): SetupForm {
  return {
    professionalTitle: profile.professionalTitle ?? '',
    bio: profile.bio ?? '',
    yearsOfExperience: profile.yearsOfExperience?.toString() ?? '',
    location: profile.location ?? '',
    timezone: profile.timezone ?? deviceTimezone(),
    remotePreference: profile.remotePreference ?? '',
    roleIds: profile.roles.map(({ id }) => id),
    skillIds: profile.skills.map(({ id }) => id),
    rateType: profile.rateType ?? '',
    minimumRate: profile.minimumRate ?? '',
    maximumRate: profile.maximumRate ?? '',
    currency: profileFormCurrency(profile.currency),
    availabilityStatus: profile.availability?.status ?? DEFAULT_AVAILABILITY,
  };
}

/** What is still missing on a step, in plain words, or null when it's done. */
function stepProblem(step: StepIndex, form: SetupForm): string | null {
  if (step === 0) {
    if (!form.professionalTitle.trim()) return 'Say what you do, for example "Product designer".';
    if (form.bio.trim().length < MIN_PUBLISHABLE_BIO_LENGTH) return `Write at least ${MIN_PUBLISHABLE_BIO_LENGTH} characters about yourself.`;
    if (form.yearsOfExperience.trim() === '') return 'Add your years of experience.';
    if (!form.location.trim()) return 'Add the city you work from.';
    if (!form.remotePreference) return 'Choose how you like to work.';
    return null;
  }
  if (step === 1) {
    if (form.roleIds.length === 0) return 'Choose at least one role.';
    if (form.skillIds.length === 0) return 'Add at least one skill.';
    if (!form.rateType) return 'Choose how you charge.';
    if (rateTypeNeedsAmounts(form.rateType)) {
      const min = numberOrNull(form.minimumRate);
      const max = numberOrNull(form.maximumRate);
      if (min == null || max == null) return 'Add your lowest and highest price.';
      if (min > max) return 'Your highest price must be at least your lowest price.';
    }
    return null;
  }
  return null;
}

/** The PATCH body for one step: only that step's fields are sent. */
function stepPayload(step: StepIndex, form: SetupForm, existingSkillLevels: Map<string, string>) {
  if (step === 0) {
    return {
      professionalTitle: form.professionalTitle.trim(),
      bio: form.bio.trim(),
      yearsOfExperience: numberOrNull(form.yearsOfExperience),
      location: form.location.trim(),
      timezone: form.timezone.trim() || deviceTimezone(),
      remotePreference: form.remotePreference || null,
    };
  }
  const amounts = rateTypeNeedsAmounts(form.rateType);
  return {
    roleIds: form.roleIds,
    // Keep any level the person already set in the full editor.
    skills: form.skillIds.map((skillId) => ({ skillId, proficiency: existingSkillLevels.get(skillId) ?? DEFAULT_SKILL_PROFICIENCY })),
    rateType: form.rateType || null,
    minimumRate: amounts ? numberOrNull(form.minimumRate) : null,
    maximumRate: amounts ? numberOrNull(form.maximumRate) : null,
    currency: form.currency,
    availability: { status: form.availabilityStatus, weeklyAvailableHours: null, availableFrom: null },
  };
}

interface FreelancerSetupProps {
  /** Mark the account as set up and leave the setup. */
  onFinish: () => Promise<void>;
  /** Switch this account to the team (workspace) setup instead. */
  onSwitchToTeam: () => Promise<void>;
}

/**
 * Guided first-run setup for freelancers: three short steps instead of the
 * workspace wizard. Each step saves straight to the professional profile, so
 * nothing typed is lost if they leave and come back.
 */
export function FreelancerSetup({ onFinish, onSwitchToTeam }: FreelancerSetupProps) {
  const [profile, setProfile] = useState<ProfessionalProfile | null>(null);
  const [roles, setRoles] = useState<ProfessionalRoleOption[]>([]);
  const [skills, setSkills] = useState<SkillOption[]>([]);
  const [form, setForm] = useState<SetupForm | null>(null);
  const [step, setStep] = useState<StepIndex>(0);
  const [skillToAdd, setSkillToAdd] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const [profileResponse, rolesResponse, skillsResponse] = await Promise.all([
        fetch('/api/talent/profile/me'),
        fetch('/api/talent/roles'),
        fetch('/api/talent/skills'),
      ]);
      for (const response of [profileResponse, rolesResponse, skillsResponse]) {
        if (!response.ok) throw new Error(await readApiMessage(response));
      }
      const [profileBody, rolesBody, skillsBody] = await Promise.all([
        profileResponse.json(), rolesResponse.json(), skillsResponse.json(),
      ]);
      let current: ProfessionalProfile | null = profileBody.profile ?? null;
      if (!current) {
        // The profile is the freelancer's account content; create its private draft now.
        const created = await fetch('/api/talent/profile', { method: 'POST' });
        if (created.ok) {
          current = (await created.json()).profile;
        } else {
          // A second tab may have created it first: read it back instead.
          const again = await fetch('/api/talent/profile/me');
          current = again.ok ? (await again.json()).profile ?? null : null;
          if (!current) throw new Error(await readApiMessage(created));
        }
      }
      if (!active || !current) return;
      setProfile(current);
      setForm(formFromProfile(current));
      setRoles(rolesBody.roles ?? []);
      setSkills(skillsBody.skills ?? []);
    })().catch((cause) => {
      if (active) setLoadError(cause instanceof Error ? cause.message : 'Could not start your setup.');
    });
    return () => { active = false; };
  }, []);

  const skillsByCategory = useMemo(() => groupSkillsByCategory(skills), [skills]);
  const skillName = useMemo(() => new Map(skills.map((skill) => [skill.id, skill.name])), [skills]);
  const existingSkillLevels = useMemo(
    () => new Map((profile?.skills ?? []).map((skill) => [skill.id, skill.proficiency as string])),
    [profile],
  );

  function update<K extends keyof SetupForm>(field: K, value: SetupForm[K]) {
    setForm((current) => (current ? { ...current, [field]: value } : current));
    setError(null);
  }

  function toggleRole(roleId: string) {
    if (!form) return;
    update('roleIds', form.roleIds.includes(roleId) ? form.roleIds.filter((id) => id !== roleId) : [...form.roleIds, roleId]);
  }

  function addSkill() {
    if (!form || !skillToAdd || form.skillIds.includes(skillToAdd)) return;
    update('skillIds', [...form.skillIds, skillToAdd]);
    setSkillToAdd('');
  }

  /** Save the current step, then move forward. */
  async function next() {
    if (!form) return;
    const problem = stepProblem(step, form);
    if (problem) { setError(problem); return; }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/talent/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stepPayload(step, form, existingSkillLevels)),
      });
      if (!response.ok) throw new Error(await readApiMessage(response));
      setProfile((await response.json()).profile);
      setStep((current) => Math.min(LAST_STEP, current + 1) as StepIndex);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this step.');
    } finally {
      setBusy(false);
    }
  }

  /** Publish the profile, then finish. Steps 1 and 2 already saved every required field. */
  async function publishAndFinish() {
    setBusy(true);
    setError(null);
    try {
      if (profile?.status !== 'PUBLISHED') {
        const response = await fetch('/api/talent/profile/publish', { method: 'POST' });
        if (!response.ok) throw new Error(await readApiMessage(response));
      }
      await onFinish();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not publish your profile.');
      setBusy(false);
    }
  }

  /** Leave now; the home page keeps a nudge to finish the profile. */
  async function finishLater() {
    setBusy(true);
    setError(null);
    try {
      await onFinish();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not finish your setup.');
      setBusy(false);
    }
  }

  async function switchToTeam() {
    setBusy(true);
    try {
      await onSwitchToTeam();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not switch to team setup.');
      setBusy(false);
    }
  }

  if (loadError) {
    return (
      <main className={setupStyles.shell}>
        <div className={styles.error} role="alert">{loadError}</div>
        <button type="button" className={styles.secondaryButton} onClick={() => window.location.reload()}>Try again</button>
      </main>
    );
  }
  if (!form) return <div className={styles.loading}>Getting your profile ready…</div>;

  const current = STEPS[step];
  const progress = `${Math.round(((step + 1) / STEPS.length) * 100)}%`;

  return (
    <main className={setupStyles.shell}>
      <header className={setupStyles.header}>
        <div className={setupStyles.headerRow}>
          <span className={setupStyles.stepCount}>Step {step + 1} of {STEPS.length}</span>
          <button type="button" className={styles.textButton} onClick={finishLater} disabled={busy}>Finish later</button>
        </div>
        <div
          className={setupStyles.progressTrack}
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={step + 1}
        >
          {/* dynamic: progress through the steps */}
          <div className={setupStyles.progressFill} style={{ width: progress }} />
        </div>
      </header>

      <section className={setupStyles.body} aria-labelledby="freelancer-step-title">
        <h1 id="freelancer-step-title" className={setupStyles.title}>{current.title}</h1>
        <p className={setupStyles.intro}>{current.intro}</p>

        {step === 0 && (
          <div className={styles.fieldGrid}>
            <div className={styles.fieldFull}>
              <label htmlFor="setup-title">What do you do?</label>
              <input id="setup-title" value={form.professionalTitle} onChange={(event) => update('professionalTitle', event.target.value)} maxLength={120} placeholder="Product designer" autoComplete="organization-title" />
            </div>
            <div className={styles.fieldFull}>
              <label htmlFor="setup-bio">About you</label>
              <textarea id="setup-bio" value={form.bio} onChange={(event) => update('bio', event.target.value)} maxLength={4000} placeholder="The work you do best, who you've done it for and how you work." />
              <span className={styles.hint}>
                {form.bio.trim().length < MIN_PUBLISHABLE_BIO_LENGTH
                  ? `${MIN_PUBLISHABLE_BIO_LENGTH - form.bio.trim().length} more characters needed`
                  : 'Looks good'}
              </span>
            </div>
            <div className={styles.field}>
              <label htmlFor="setup-years">Years of experience</label>
              <input id="setup-years" type="number" inputMode="numeric" min="0" max="80" value={form.yearsOfExperience} onChange={(event) => update('yearsOfExperience', event.target.value)} />
            </div>
            <div className={styles.field}>
              <label htmlFor="setup-location">City</label>
              <input id="setup-location" value={form.location} onChange={(event) => update('location', event.target.value)} maxLength={120} placeholder="Lagos, Nigeria" autoComplete="address-level2" />
            </div>
            <div className={styles.field}>
              <label htmlFor="setup-remote">How you like to work</label>
              <select id="setup-remote" value={form.remotePreference} onChange={(event) => update('remotePreference', event.target.value as RemotePreference | '')}>
                <option value="">Choose one</option>
                {REMOTE_PREFERENCES.map((value) => <option value={value} key={value}>{humanizeEnum(value)}</option>)}
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="setup-timezone">Time zone</label>
              <input id="setup-timezone" value={form.timezone} onChange={(event) => update('timezone', event.target.value)} maxLength={100} />
              <span className={styles.hint}>Filled in from your device.</span>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className={setupStyles.stack}>
            <fieldset className={setupStyles.fieldset}>
              <legend className={styles.legend}>Roles (up to {MAX_PROFILE_ROLES})</legend>
              <div className={styles.choiceGrid}>
                {roles.map((role) => (
                  <label className={styles.choice} key={role.id}>
                    <input
                      type="checkbox"
                      checked={form.roleIds.includes(role.id)}
                      disabled={!form.roleIds.includes(role.id) && form.roleIds.length >= MAX_PROFILE_ROLES}
                      onChange={() => toggleRole(role.id)}
                    />
                    <span>{role.name}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className={styles.fieldFull}>
              <label htmlFor="setup-skill">Skills</label>
              <div className={styles.skillPicker}>
                <select id="setup-skill" className={styles.inlineSelect} value={skillToAdd} onChange={(event) => setSkillToAdd(event.target.value)}>
                  <option value="">Choose a skill</option>
                  {skillsByCategory.map(([category, categorySkills]) => (
                    <optgroup label={humanizeEnum(category)} key={category}>
                      {categorySkills.map((skill) => (
                        <option value={skill.id} key={skill.id} disabled={form.skillIds.includes(skill.id)}>{skill.name}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <button type="button" className={styles.secondaryButton} onClick={addSkill} disabled={!skillToAdd || form.skillIds.length >= MAX_PROFILE_SKILLS}>
                  Add
                </button>
              </div>
              {form.skillIds.length > 0 && (
                <ul className={setupStyles.skillList} aria-label="Your skills">
                  {form.skillIds.map((skillId) => (
                    <li key={skillId} className={styles.chip}>
                      {skillName.get(skillId) ?? 'Skill'}
                      <button
                        type="button"
                        className={setupStyles.removeSkill}
                        onClick={() => update('skillIds', form.skillIds.filter((id) => id !== skillId))}
                        aria-label={`Remove ${skillName.get(skillId) ?? 'skill'}`}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className={styles.fieldGrid}>
              <div className={styles.field}>
                <label htmlFor="setup-rate-type">How you charge</label>
                <select id="setup-rate-type" value={form.rateType} onChange={(event) => update('rateType', event.target.value as RateType | '')}>
                  <option value="">Choose one</option>
                  {RATE_TYPES.map((value) => <option value={value} key={value}>{humanizeEnum(value)}</option>)}
                </select>
              </div>
              <div className={styles.field}>
                <label htmlFor="setup-availability">Availability</label>
                <select id="setup-availability" value={form.availabilityStatus} onChange={(event) => update('availabilityStatus', event.target.value as AvailabilityStatus)}>
                  {AVAILABILITY_STATUSES.map((value) => <option value={value} key={value}>{humanizeEnum(value)}</option>)}
                </select>
              </div>
              {rateTypeNeedsAmounts(form.rateType) && (
                <>
                  <div className={styles.field}>
                    <label htmlFor="setup-min">Lowest price ({form.currency})</label>
                    <input id="setup-min" type="number" inputMode="decimal" min="0" step="0.01" value={form.minimumRate} onChange={(event) => update('minimumRate', event.target.value)} />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="setup-max">Highest price ({form.currency})</label>
                    <input id="setup-max" type="number" inputMode="decimal" min="0" step="0.01" value={form.maximumRate} onChange={(event) => update('maximumRate', event.target.value)} />
                  </div>
                </>
              )}
              {PAYMENT_CURRENCIES.length > 1 && (
                <div className={styles.field}>
                  <label htmlFor="setup-currency">Currency</label>
                  <select id="setup-currency" value={form.currency} onChange={(event) => update('currency', event.target.value)}>
                    {PAYMENT_CURRENCIES.map((code) => <option value={code} key={code}>{code}</option>)}
                  </select>
                </div>
              )}
            </div>
            <p className={styles.hint}>Clients pay in {form.currency}. The final price is agreed in each contract.</p>
          </div>
        )}

        {step === 2 && <PayoutAccountCard title="Your bank account" />}

        {error && <div className={styles.error} role="alert">{error}</div>}
      </section>

      <footer className={setupStyles.footer}>
        {step > 0 && (
          <button type="button" className={styles.secondaryButton} onClick={() => setStep((current) => (current - 1) as StepIndex)} disabled={busy}>
            <ArrowLeft size={16} aria-hidden="true" /> Back
          </button>
        )}
        {step < LAST_STEP ? (
          <button type="button" className={cn(styles.primaryButton, setupStyles.grow)} onClick={next} disabled={busy}>
            {busy ? 'Saving…' : 'Continue'} <ArrowRight size={16} aria-hidden="true" />
          </button>
        ) : (
          <button type="button" className={cn(styles.primaryButton, setupStyles.grow)} onClick={publishAndFinish} disabled={busy}>
            {profile?.status === 'PUBLISHED' ? <Check size={16} aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
            {busy ? 'Publishing…' : profile?.status === 'PUBLISHED' ? 'Go to my home' : 'Publish my profile'}
          </button>
        )}
      </footer>

      <p className={setupStyles.switch}>
        Here to run projects with a team instead?{' '}
        <button type="button" className={styles.textButton} onClick={switchToTeam} disabled={busy}>Set up a team workspace</button>
      </p>
    </main>
  );
}
