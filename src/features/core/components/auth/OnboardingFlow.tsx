'use client';

import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { ArrowRight, ArrowLeft, Check, Users, Briefcase, Layers, Rocket, X, SkipForward, FileText } from 'lucide-react';
import { PROJECT_TEMPLATES } from '@/features/core/model/templates';
import { addDateOnlyDays, addDateOnlyMonths, localDateString } from '@/shared/utils/date-only';
import type { OnboardingData, UserProfile } from './useAuth';
import { cn } from '@/lib/utils';

interface OnboardingFlowProps {
  user: UserProfile;
  onComplete: (data: OnboardingData) => void;
  onSkip: () => void;
  /** True while the finished setup is being saved — locks the final button. */
  submitting?: boolean;
  /**
   * Offer the other sign-up path (e.g. "Here to find freelance work?") for
   * someone who picked the wrong option. Shown beside the skip controls.
   */
  switchPrompt?: { question: string; actionLabel: string; onSelect: () => void; disabled?: boolean };
}

/**
 * Two steps, because the first minute decides whether the name "Swifter"
 * is true. The old wizard also asked for a display name (already given at
 * sign-up), an avatar colour, a job title and a default view that nothing
 * in the app ever read. Those stay editable in Settings.
 */
const STEPS = ['Your project', 'Invite your team'];

/** "Blank" is the absence of a template; kept as a sentinel id for the chip row. */
const BLANK_TEMPLATE_ID = '';

/** Quick finish-date choices, relative to today. */
const FINISH_PRESETS: Array<{ id: string; label: string; resolve: (today: string) => string }> = [
  { id: '2w', label: 'In 2 weeks', resolve: (today) => addDateOnlyDays(today, 14) },
  { id: '1m', label: 'In 1 month', resolve: (today) => addDateOnlyMonths(today, 1) },
  { id: '3m', label: 'In 3 months', resolve: (today) => addDateOnlyMonths(today, 3) },
];

/** Simple email shape check; the server validates properly. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const INPUT = 'w-full rounded-btn border border-border bg-card px-3.5 py-[11px] text-sm text-foreground outline-none transition-[border-color,box-shadow] duration-200 focus:border-primary focus:shadow-[0_0_0_3px_rgba(254,128,41,0.12)]';
const STEP_ICON_BOX = 'mb-6 flex h-[52px] w-[52px] items-center justify-center rounded-2xl';
const STEP_HEADING = 'mb-2 font-extrabold tracking-[-0.3px]';
const STEP_INTRO = 'leading-[1.6] text-muted-foreground';
const FIELD_LABEL = 'block text-[13px] font-semibold text-foreground';
const CHIP = 'cursor-pointer rounded-lg px-3.5 py-[7px] text-[13px] transition-all duration-150';
const CHIP_ON = 'border-[1.5px] border-primary bg-accent font-semibold text-accent-dark';
const CHIP_OFF = 'border border-border bg-card font-normal text-muted-foreground';

function useIsMobile(breakpoint = 768) {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < breakpoint);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [breakpoint]);
  return isMobile;
}

export function OnboardingFlow({ user, onComplete, onSkip, submitting = false, switchPrompt }: OnboardingFlowProps) {
  const isMobile = useIsMobile(768);
  const [step, setStep] = useState(0);
  const [animDir, setAnimDir] = useState<'forward' | 'back'>('forward');

  // The person's calendar day, captured once so presets and the plan agree.
  const today = useMemo(() => localDateString(new Date()), []);

  // Project step
  const [projectName, setProjectName] = useState('');
  const [projectDesc, setProjectDesc] = useState('');
  const [templateId, setTemplateId] = useState(BLANK_TEMPLATE_ID);
  const [finishBy, setFinishBy] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);

  // Team step — real email addresses; the server creates the invitations.
  const [invitedMembers, setInvitedMembers] = useState<Set<string>>(new Set());
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteError, setInviteError] = useState('');

  useEffect(() => { if (step === 0) nameRef.current?.focus(); }, [step]);

  const selectedTemplate = PROJECT_TEMPLATES.find((t) => t.id === templateId) ?? null;
  const canProceed = step !== 0 || projectName.trim().length > 0;

  const goNext = useCallback(() => {
    if (!canProceed || step >= STEPS.length - 1) return;
    setAnimDir('forward');
    setStep((s) => s + 1);
  }, [canProceed, step]);

  const goBack = useCallback(() => {
    if (step === 0) return;
    setAnimDir('back');
    setStep((s) => s - 1);
  }, [step]);

  const addInviteEmail = useCallback(() => {
    const clean = inviteEmail.trim().toLowerCase();
    if (!clean) { setInviteError(''); return; }
    if (!EMAIL_PATTERN.test(clean)) { setInviteError('Enter a valid email address'); return; }
    setInvitedMembers((prev) => new Set(prev).add(clean));
    setInviteEmail('');
    setInviteError('');
  }, [inviteEmail]);

  const removeInviteEmail = useCallback((email: string) => {
    setInvitedMembers((prev) => { const next = new Set(prev); next.delete(email); return next; });
  }, []);

  const handleFinalSubmit = useCallback(() => {
    if (submitting) return;
    // An address typed but not yet added is clearly meant to be invited.
    const pending = inviteEmail.trim().toLowerCase();
    const invites = new Set(invitedMembers);
    if (pending && EMAIL_PATTERN.test(pending)) invites.add(pending);
    onComplete({
      name: user.name,
      projectName: projectName.trim(),
      projectDesc: projectDesc.trim(),
      templateId: templateId || undefined,
      startDate: today,
      // A cleared or past date simply means "no deadline".
      finishBy: finishBy && finishBy >= today ? finishBy : undefined,
      invitedMembers: [...invites],
      preferences: { enableNotifications: true },
    });
  }, [submitting, inviteEmail, invitedMembers, onComplete, user.name, projectName, projectDesc, templateId, today, finishBy]);

  const isLastStep = step === STEPS.length - 1;
  const progress = ((step + 1) / STEPS.length) * 100;
  const animClasses = animDir === 'forward' ? 'animate-[fadeSlideIn_0.3s_ease]' : 'animate-[fadeSlideBack_0.3s_ease]';

  const primaryButton = isLastStep ? (
    <button
      onClick={handleFinalSubmit}
      disabled={submitting}
      aria-busy={submitting}
      className={cn(
        'flex items-center gap-2 rounded-btn border-0 bg-primary px-6 py-2.5 text-sm font-bold text-white transition-all duration-200',
        submitting ? 'cursor-wait opacity-70' : 'cursor-pointer',
      )}
    >
      <Rocket size={16} /> {submitting ? 'Opening your project…' : invitedMembers.size > 0 ? 'Invite and open project' : 'Open my project'}
    </button>
  ) : (
    <button
      onClick={goNext}
      disabled={!canProceed}
      className={cn(
        'flex items-center gap-2 rounded-btn border-0 px-6 py-2.5 text-sm font-bold transition-all duration-200',
        canProceed ? 'cursor-pointer bg-primary text-white' : 'cursor-not-allowed bg-border text-ink-faint',
      )}
    >
      Continue <ArrowRight size={16} />
    </button>
  );

  const backButton = step > 0 ? (
    <button onClick={goBack} className="flex cursor-pointer items-center gap-1.5 rounded-lg border-0 bg-transparent px-4 py-2 text-sm font-semibold text-muted-foreground">
      <ArrowLeft size={16} /> Back
    </button>
  ) : <div />;

  const animations = (
    <style>{`
      @keyframes fadeSlideIn { from { opacity: 0; transform: translateX(24px); } to { opacity: 1; transform: translateX(0); } }
      @keyframes fadeSlideBack { from { opacity: 0; transform: translateX(-24px); } to { opacity: 1; transform: translateX(0); } }
    `}</style>
  );

  // ---- MOBILE LAYOUT ----
  if (isMobile) {
    return (
      <div className="flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground">
        <div className="flex shrink-0 items-center justify-between border-b border-border bg-card px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary">
              <Layers size={13} color="#FFFFFF" />
            </div>
            <div>
              <div className="text-[13px] font-bold leading-tight text-foreground">{STEPS[step]}</div>
              <div className="text-[11px] font-medium text-muted-foreground">Step {step + 1} of {STEPS.length}</div>
            </div>
          </div>
          <button onClick={onSkip} disabled={submitting} className="flex cursor-pointer items-center gap-1 rounded-md border border-border bg-transparent px-2.5 py-1.5 text-xs font-semibold text-muted-foreground">
            <SkipForward size={13} /> Skip
          </button>
        </div>
        <div className="h-1 shrink-0 bg-border">
          {/* dynamic value from state — animated width percentage */}
          <div style={{ width: `${progress}%` }} className="h-full bg-primary transition-[width] duration-[400ms] ease-[ease]" />
        </div>
        {switchPrompt && step === 0 && (
          <p className="m-0 shrink-0 border-b border-border bg-card px-4 py-2 text-xs text-muted-foreground">
            {switchPrompt.question}{' '}
            <button type="button" onClick={switchPrompt.onSelect} disabled={switchPrompt.disabled} className="min-h-8 cursor-pointer border-0 bg-transparent p-0 font-semibold text-primary">
              {switchPrompt.actionLabel}
            </button>
          </p>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto [-webkit-overflow-scrolling:touch]">
          <div key={step} className={cn('px-5 pt-5 pb-6', animClasses)}>{renderStepContent()}</div>
        </div>
        <div className="flex shrink-0 items-center justify-between border-t border-border bg-card px-4 pt-3 pb-4">
          {backButton}
          {primaryButton}
        </div>
        {animations}
      </div>
    );
  }

  // ---- DESKTOP LAYOUT ----
  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
      <div className="relative flex w-[280px] shrink-0 flex-col overflow-hidden bg-linear-to-b from-[#1F2124] to-[#2D2F33] px-7 py-10">
        <div className="mb-12 flex items-center gap-2">
          <div className="flex h-[30px] w-[30px] items-center justify-center rounded-lg bg-primary">
            <Layers size={15} color="#FFFFFF" />
          </div>
          <span className="text-base font-extrabold tracking-[-0.3px] text-white">Swifter Manager</span>
        </div>
        <div className="mb-8">
          <div className="mb-2 flex justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.5px] text-white/50">Setup progress</span>
            <span className="text-xs font-bold text-primary">{step + 1}/{STEPS.length}</span>
          </div>
          <div className="h-1.5 rounded-[3px] bg-white/[0.08]">
            {/* dynamic value from state — animated width percentage */}
            <div style={{ width: `${progress}%` }} className="h-full rounded-[3px] bg-primary transition-[width] duration-[400ms] ease-[ease]" />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          {STEPS.map((label, i) => {
            const isActive = i === step;
            const isDone = i < step;
            return (
              <div key={label} className={cn('flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors duration-200', isActive ? 'bg-[rgba(254,128,41,0.12)]' : 'bg-transparent')}>
                <div className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-all duration-200',
                  isDone ? 'bg-primary text-white' : isActive ? 'bg-[rgba(254,128,41,0.2)] text-primary' : 'bg-white/[0.06] text-white/30',
                )}>
                  {isDone ? <Check size={14} /> : i + 1}
                </div>
                <span className={cn('text-sm transition-all duration-200', isActive ? 'font-semibold text-white' : isDone ? 'font-normal text-white/60' : 'font-normal text-white/30')}>{label}</span>
              </div>
            );
          })}
        </div>
        <div className="mt-auto flex flex-col gap-3 pt-6">
          {/* Only offered before the person has started on a team project. */}
          {switchPrompt && step === 0 && (
            <p className="m-0 text-[13px] leading-snug text-white/60">
              {switchPrompt.question}{' '}
              <button type="button" onClick={switchPrompt.onSelect} disabled={switchPrompt.disabled} className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-white underline underline-offset-2">
                {switchPrompt.actionLabel}
              </button>
            </p>
          )}
          <button onClick={onSkip} disabled={submitting} className="cursor-pointer border-0 bg-transparent p-0 text-[13px] text-white/40">
            Skip setup for now
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div key={step} className={cn('mx-auto w-full max-w-[580px] px-10 pt-8 pb-6', animClasses)}>{renderStepContent()}</div>
        </div>
        <div className="flex shrink-0 items-center justify-between border-t border-border bg-card px-10 pt-2.5 pb-4">
          {backButton}
          {primaryButton}
        </div>
      </div>
      {animations}
    </div>
  );

  // ---- STEP CONTENT ----
  function renderStepContent() {
    return step === 0 ? renderProjectStep() : renderTeamStep();
  }

  function renderProjectStep() {
    return (
      <>
        <div className={cn(STEP_ICON_BOX, 'bg-[rgba(8,145,178,0.1)]')}>
          <Briefcase size={24} className="text-teal" />
        </div>
        <h2 className={cn(STEP_HEADING, isMobile ? 'text-[22px]' : 'text-[28px]')}>What are you working on?</h2>
        <p className={cn(STEP_INTRO, isMobile ? 'mb-6 text-sm' : 'mb-8 text-[15px]')}>
          Name it, pick a starting plan and a finish date. Your tasks are ready the moment you open it.
        </p>

        <div className="mb-6">
          <label htmlFor="onboarding-project-name" className={cn(FIELD_LABEL, 'mb-1.5')}>Project name</label>
          <input
            id="onboarding-project-name"
            ref={nameRef}
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); goNext(); } }}
            placeholder="e.g. Website launch"
            maxLength={120}
            className={INPUT}
          />
        </div>

        <div className="mb-6">
          <span className={cn(FIELD_LABEL, 'mb-2')}>Start with</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Start with">
            <button type="button" role="radio" aria-checked={templateId === BLANK_TEMPLATE_ID} onClick={() => setTemplateId(BLANK_TEMPLATE_ID)} className={cn(CHIP, templateId === BLANK_TEMPLATE_ID ? CHIP_ON : CHIP_OFF)}>
              <FileText size={13} className="mr-1 inline align-[-2px]" /> Blank
            </button>
            {PROJECT_TEMPLATES.map((t) => (
              <button key={t.id} type="button" role="radio" aria-checked={templateId === t.id} onClick={() => setTemplateId(t.id)} className={cn(CHIP, templateId === t.id ? CHIP_ON : CHIP_OFF)}>
                <span aria-hidden className="mr-1">{t.icon}</span>{t.name}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {selectedTemplate
              ? `${selectedTemplate.taskCount} tasks with dates and order, assigned to you. Edit anything later.`
              : 'An empty project. Add tasks from the board in one line each.'}
          </p>
        </div>

        <div className="mb-6">
          <span className={cn(FIELD_LABEL, 'mb-2')}>Finish by <span className="font-normal text-ink-faint">(optional)</span></span>
          <div className="flex flex-wrap items-center gap-2">
            {FINISH_PRESETS.map((preset) => {
              const value = preset.resolve(today);
              return (
                <button key={preset.id} type="button" aria-pressed={finishBy === value} onClick={() => setFinishBy(finishBy === value ? '' : value)} className={cn(CHIP, finishBy === value ? CHIP_ON : CHIP_OFF)}>
                  {preset.label}
                </button>
              );
            })}
            <input
              type="date"
              aria-label="Finish date"
              value={finishBy}
              min={today}
              onChange={(e) => setFinishBy(e.target.value)}
              className={cn(INPUT, 'w-auto py-[7px]')}
            />
          </div>
          {selectedTemplate && finishBy && (
            <p className="mt-2 text-xs text-muted-foreground">The plan is spread out to finish on this day.</p>
          )}
        </div>

        <div>
          <label htmlFor="onboarding-project-desc" className={cn(FIELD_LABEL, 'mb-1.5')}>Description <span className="font-normal text-ink-faint">(optional)</span></label>
          <textarea
            id="onboarding-project-desc"
            value={projectDesc}
            onChange={(e) => setProjectDesc(e.target.value)}
            placeholder="What does done look like?"
            rows={2}
            maxLength={500}
            className={cn(INPUT, 'min-h-[64px] resize-y')}
          />
        </div>
      </>
    );
  }

  function renderTeamStep() {
    return (
      <>
        <div className={cn(STEP_ICON_BOX, 'bg-[rgba(22,163,74,0.1)]')}>
          <Users size={24} className="text-green" />
        </div>
        <h2 className={cn(STEP_HEADING, isMobile ? 'text-[22px]' : 'text-[28px]')}>Who&apos;s working with you?</h2>
        <p className={cn(STEP_INTRO, isMobile ? 'mb-6 text-sm' : 'mb-8 text-[15px]')}>
          Optional. Add emails and we&apos;ll send invitations when you open the project. Working alone? Just open it.
        </p>

        <div className="mb-2 flex gap-2">
          <input
            type="email"
            autoFocus
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addInviteEmail(); } }}
            placeholder="teammate@company.com"
            className={cn(INPUT, 'flex-1')}
          />
          <button
            onClick={addInviteEmail}
            disabled={!inviteEmail.trim()}
            className={cn(
              'h-11 shrink-0 whitespace-nowrap rounded-btn border-0 px-4 text-[13px] font-semibold',
              inviteEmail.trim() ? 'cursor-pointer bg-primary text-white' : 'cursor-not-allowed bg-border text-white',
            )}
          >Add</button>
        </div>
        {inviteError && <div className="mb-2 text-xs text-red">{inviteError}</div>}

        {invitedMembers.size > 0 && (
          <div className="flex flex-col gap-2">
            {[...invitedMembers].map((email) => (
              <div key={email} className={cn('flex items-center gap-2.5 rounded-xl border border-border bg-card', isMobile ? 'px-3 py-2.5' : 'px-4 py-3')}>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-accent text-primary">
                  <Users size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-foreground">{email}</div>
                  <div className="text-xs text-muted-foreground">Invitation will be sent</div>
                </div>
                <button onClick={() => removeInviteEmail(email)} className="flex cursor-pointer border-0 bg-transparent p-1 text-muted-foreground" aria-label={`Remove ${email}`}>
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </>
    );
  }
}
