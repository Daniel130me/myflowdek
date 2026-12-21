'use client';

import { useState, useCallback, useMemo, useEffect } from 'react';
import {
  ArrowRight, ArrowLeft, Check, Users, Briefcase, Palette, Sparkles, Layers, Rocket,
  LayoutDashboard, Kanban, Table2, CalendarDays, BarChart3, GanttChart, X, SkipForward,
} from 'lucide-react';
import { PROJECT_COLORS } from '@/features/core/model';
import { dataColorStyle } from '@/features/core/model/palette';
import type { OnboardingData, UserProfile } from './useAuth';
import { cn } from '@/lib/utils';

interface OnboardingFlowProps {
  user: UserProfile;
  onComplete: (data: OnboardingData) => void;
  onUpdateUser: (patch: Partial<UserProfile>) => void;
  onSkip: () => void;
  /**
   * Offer the other sign-up path (e.g. "Here to find freelance work?") for
   * someone who picked the wrong option. Shown beside the skip controls.
   */
  switchPrompt?: { question: string; actionLabel: string; onSelect: () => void; disabled?: boolean };
}

const STEPS = ['Welcome', 'Your Project', 'Invite Team', 'Preferences'];

const ROLE_OPTIONS = ['Project Manager', 'Product Designer', 'Frontend Engineer', 'Backend Engineer', 'QA Engineer', 'Content Strategist', 'DevOps Engineer', 'Other'];

const VIEW_OPTIONS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, desc: 'Overview & stats' },
  { id: 'board', label: 'Board', icon: Kanban, desc: 'Kanban columns' },
  { id: 'sheet', label: 'Sheet', icon: Table2, desc: 'Spreadsheet view' },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays, desc: 'Date timeline' },
  { id: 'reports', label: 'Reports', icon: BarChart3, desc: 'Analytics' },
  { id: 'timeline', label: 'Timeline', icon: GanttChart, desc: 'Gantt chart' },
];

/* Shared text-input classes; the focus ring is React-state driven (`focused`),
   not CSS :focus, so callers merge `INPUT_FOCUS` conditionally via cn(). */
const INPUT_BASE = 'w-full rounded-btn border border-border bg-card px-3.5 py-[11px] text-sm text-foreground outline-none transition-[border-color,box-shadow] duration-200';
const INPUT_FOCUS = 'border-primary shadow-[0_0_0_3px_rgba(254,128,41,0.12)]';

/** Step-icon square (rounded 14) above each step heading. */
const STEP_ICON_BOX = 'mb-6 flex h-[52px] w-[52px] items-center justify-center rounded-2xl';
const STEP_HEADING = 'mb-2 font-extrabold tracking-[-0.3px]';
const STEP_INTRO = 'leading-[1.6] text-muted-foreground';
const FIELD_LABEL = 'block text-[13px] font-semibold text-foreground';

/** Color swatch button — the color itself is user data, so it travels through
    the `--data-color` bridge; everything static (shape, ring) is classes. */
const SWATCH_BASE = 'cursor-pointer bg-(--data-color) p-0 outline-none transition-all duration-150';
const SWATCH_SELECTED = 'border-[2.5px] border-white shadow-[0_0_0_2px_var(--data-color)]';
const SWATCH_SELECTED_THICK = 'border-[2.5px] border-white shadow-[0_0_0_2.5px_var(--data-color)]';
const SWATCH_IDLE = 'border-2 border-transparent';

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

export function OnboardingFlow({ user, onComplete, onUpdateUser, onSkip, switchPrompt }: OnboardingFlowProps) {
  const isMobile = useIsMobile(768);
  const [step, setStep] = useState(0);
  const [animDir, setAnimDir] = useState<'forward' | 'back'>('forward');
  const [animKey, setAnimKey] = useState(0);

  // Step 0 state
  const [displayName, setDisplayName] = useState(user.name);
  const [role, setRole] = useState(user.role);
  const [otherRole, setOtherRole] = useState('');
  const [avatarColor, setAvatarColor] = useState(user.avatarColor);

  // Step 1 state
  const [projectName, setProjectName] = useState('');
  const [projectColor, setProjectColor] = useState(PROJECT_COLORS[0]);
  const [projectDesc, setProjectDesc] = useState('');

  // Step 2 state — list of invitee emails. The server's onboarding
  // endpoint expects an array of email strings (it creates Invitation
  // records with those addresses), so we no longer seed the list with the
  // demo TEAM ids. The user types real email addresses instead.
  const [invitedMembers, setInvitedMembers] = useState<Set<string>>(new Set());
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteError, setInviteError] = useState('');

  // Step 3 state
  const [defaultView, setDefaultView] = useState('dashboard');
  const [enableNotifs, setEnableNotifs] = useState(true);
  // Matches the app-wide default (next-themes defaultTheme="system").
  const [themeChoice, setThemeChoice] = useState<'light' | 'dark' | 'system'>('system');

  const [focused, setFocused] = useState<string | null>(null);

  const goNext = useCallback(() => {
    if (step < STEPS.length - 1) {
      setAnimDir('forward');
      setAnimKey(k => k + 1);
      setStep(s => s + 1);
    }
  }, [step]);

  const goBack = useCallback(() => {
    if (step > 0) {
      setAnimDir('back');
      setAnimKey(k => k + 1);
      setStep(s => s - 1);
    }
  }, [step]);

  const addInviteEmail = useCallback(() => {
    const clean = inviteEmail.trim().toLowerCase();
    if (!clean) { setInviteError(''); return; }
    // Lightweight email format check — the server does its own validation
    // when the invitation is created, but we want to surface obvious typos
    // before the user moves on.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setInviteError('Enter a valid email address');
      return;
    }
    setInvitedMembers(prev => { const next = new Set(prev); next.add(clean); return next; });
    setInviteEmail('');
    setInviteError('');
  }, [inviteEmail]);

  const removeInviteEmail = useCallback((email: string) => {
    setInvitedMembers(prev => { const next = new Set(prev); next.delete(email); return next; });
  }, []);

  const resolvedRole = role === 'Other' ? otherRole.trim() || 'Other' : role;

  const handleFinish = useCallback(() => {
    if (step === 0) {
      onUpdateUser({ name: displayName.trim() || user.name, role: resolvedRole, avatarColor });
    }
    goNext();
  }, [step, displayName, resolvedRole, avatarColor, user.name, onUpdateUser, goNext]);

  const handleFinalSubmit = useCallback(() => {
    onComplete({
      // Step 1's profile choices. They were only passed to a no-op local
      // updater, so the name, role and avatar colour picked here were lost.
      name: displayName.trim() || user.name,
      jobTitle: resolvedRole,
      avatarColor,
      projectName: projectName.trim() || 'My First Project',
      projectColor,
      projectDesc: projectDesc.trim(),
      invitedMembers: [...invitedMembers],
      preferences: { defaultView, enableNotifications: enableNotifs, theme: themeChoice },
    });
  }, [displayName, user.name, resolvedRole, avatarColor, projectName, projectColor, projectDesc, invitedMembers, defaultView, enableNotifs, themeChoice, onComplete]);

  const canProceed = useMemo(() => {
    if (step === 0) {
      if (displayName.trim().length === 0) return false;
      if (role === 'Other' && otherRole.trim().length === 0) return false;
      return true;
    }
    if (step === 1) return projectName.trim().length > 0;
    return true;
  }, [step, displayName, role, otherRole, projectName]);

  const progress = ((step + 1) / STEPS.length) * 100;

  const animClasses = animDir === 'forward' ? 'animate-[fadeSlideIn_0.3s_ease]' : 'animate-[fadeSlideBack_0.3s_ease]';

  // ---- MOBILE LAYOUT ----
  if (isMobile) {
    return (
      <div className="flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground">
        {/* Mobile top bar */}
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
          <button
            onClick={onSkip}
            className="flex cursor-pointer items-center gap-1 rounded-md border border-border bg-transparent px-2.5 py-1.5 text-xs font-semibold text-muted-foreground"
          >
            <SkipForward size={13} /> Skip
          </button>
        </div>

        {/* Mobile progress bar */}
        <div className="h-1 shrink-0 bg-border">
          {/* dynamic value from state — animated width percentage */}
          <div style={{ width: `${progress}%` }} className="h-full bg-primary transition-[width] duration-[400ms] ease-[ease]" />
        </div>

        {switchPrompt && (
          <p className="m-0 shrink-0 border-b border-border bg-card px-4 py-2 text-xs text-muted-foreground">
            {switchPrompt.question}{' '}
            <button type="button" onClick={switchPrompt.onSelect} disabled={switchPrompt.disabled} className="min-h-8 cursor-pointer border-0 bg-transparent p-0 font-semibold text-primary">
              {switchPrompt.actionLabel}
            </button>
          </p>
        )}

        {/* Scrollable content area */}
        <div className="min-h-0 flex-1 overflow-y-auto [-webkit-overflow-scrolling:touch]">
          <div key={animKey} className={cn('px-5 pt-5 pb-6', animClasses)}>
            {renderStepContent()}
          </div>
        </div>

        {/* Mobile footer - always visible */}
        <div className="flex shrink-0 items-center justify-between border-t border-border bg-card px-4 pt-3 pb-4">
          {step > 0 ? (
            <button onClick={goBack} className="flex cursor-pointer items-center gap-1 rounded-btn border-0 bg-transparent px-3.5 py-2.5 text-sm font-semibold text-muted-foreground">
              <ArrowLeft size={16} /> Back
            </button>
          ) : (
            <div className="w-20" />
          )}
          {step < STEPS.length - 1 ? (
            <button
              onClick={handleFinish}
              disabled={!canProceed}
              className={cn(
                'flex items-center gap-1.5 rounded-btn border-0 px-5 py-2.5 text-sm font-bold transition-all duration-200',
                canProceed ? 'cursor-pointer bg-primary text-white' : 'cursor-not-allowed bg-border text-ink-faint',
              )}
            >
              Continue <ArrowRight size={16} />
            </button>
          ) : (
            <button
              onClick={handleFinalSubmit}
              className="flex cursor-pointer items-center gap-1.5 rounded-btn border-0 bg-sidebar px-5 py-2.5 text-sm font-bold text-white transition-all duration-200"
            >
              <Rocket size={16} /> Launch
            </button>
          )}
        </div>

        <style>{`
          @keyframes fadeSlideIn {
            from { opacity: 0; transform: translateX(20px); }
            to { opacity: 1; transform: translateX(0); }
          }
          @keyframes fadeSlideBack {
            from { opacity: 0; transform: translateX(-20px); }
            to { opacity: 1; transform: translateX(0); }
          }
        `}</style>
      </div>
    );
  }

  // ---- DESKTOP LAYOUT ----
  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
      {/* Left: Progress sidebar */}
      <div className="relative flex w-[280px] shrink-0 flex-col overflow-hidden bg-linear-to-b from-[#1F2124] to-[#2D2F33] px-7 py-10">
        {/* Logo */}
        <div className="mb-12 flex items-center gap-2">
          <div className="flex h-[30px] w-[30px] items-center justify-center rounded-lg bg-primary">
            <Layers size={15} color="#FFFFFF" />
          </div>
          <span className="text-base font-extrabold tracking-[-0.3px] text-white">Swifter Manager</span>
        </div>

        {/* Progress bar */}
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

        {/* Step indicators */}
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

        {/* Skip link (and the other sign-up path) in sidebar */}
        <div className="mt-auto flex flex-col gap-3 pt-6">
          {switchPrompt && (
            <p className="m-0 text-[13px] leading-snug text-white/60">
              {switchPrompt.question}{' '}
              <button type="button" onClick={switchPrompt.onSelect} disabled={switchPrompt.disabled} className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-white underline underline-offset-2">
                {switchPrompt.actionLabel}
              </button>
            </p>
          )}
          <button
            onClick={onSkip}
            className="cursor-pointer border-0 bg-transparent p-0 text-[13px] text-white/40"
          >
            Skip setup for now
          </button>
        </div>
      </div>

      {/* Right: Step content + footer */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Scrollable content - overflow only here so footer stays pinned */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div key={animKey} className={cn('mx-auto w-full max-w-[580px] px-10 pt-8 pb-6', animClasses)}>
            {renderStepContent()}
          </div>
        </div>

        {/* Desktop footer nav - always visible */}
        <div className="flex shrink-0 items-center justify-between border-t border-border bg-card px-10 pt-2.5 pb-4">
          <div>
            {step > 0 ? (
              <button onClick={goBack} className="flex cursor-pointer items-center gap-1.5 rounded-lg border-0 bg-transparent px-4 py-2 text-sm font-semibold text-muted-foreground transition-colors duration-150">
                <ArrowLeft size={16} /> Back
              </button>
            ) : <div />}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={onSkip}
              className="cursor-pointer rounded-lg border-0 bg-transparent px-3 py-2 text-[13px] font-medium text-muted-foreground transition-colors duration-150"
            >
              Skip setup
            </button>
            {step < STEPS.length - 1 ? (
              <button
                onClick={handleFinish}
                disabled={!canProceed}
                className={cn(
                  'flex items-center gap-2 rounded-btn border-0 px-6 py-2.5 text-sm font-bold transition-all duration-200',
                  canProceed ? 'cursor-pointer bg-primary text-white' : 'cursor-not-allowed bg-border text-ink-faint',
                )}
              >
                Continue <ArrowRight size={16} />
              </button>
            ) : (
              <button
                onClick={handleFinalSubmit}
                className="flex cursor-pointer items-center gap-2 rounded-btn border-0 bg-sidebar px-6 py-2.5 text-sm font-bold text-white transition-all duration-200"
              >
                <Rocket size={16} /> Launch Swifter Manager
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Animations */}
      <style>{`
        @keyframes fadeSlideIn {
          from { opacity: 0; transform: translateX(24px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes fadeSlideBack {
          from { opacity: 0; transform: translateX(-24px); }
          to { opacity: 1; transform: translateX(0); }
        }
      `}</style>
    </div>
  );

  // ---- STEP CONTENT RENDERER ----
  function renderStepContent() {
    if (step === 0) return renderWelcomeStep();
    if (step === 1) return renderProjectStep();
    if (step === 2) return renderTeamStep();
    if (step === 3) return renderPrefsStep();
    return null;
  }

  function renderWelcomeStep() {
    return (
      <>
        <div className={cn(STEP_ICON_BOX, 'bg-accent')}>
          <Sparkles size={24} className="text-primary" />
        </div>
        <h2 className={cn(STEP_HEADING, isMobile ? 'text-[22px]' : 'text-[28px]')}>Welcome to Swifter Manager! 🎉</h2>
        <p className={cn(STEP_INTRO, isMobile ? 'mb-6 text-sm' : 'mb-8 text-[15px]')}>Let's set up your profile. You can always change this later in settings.</p>

        {/* Avatar + name — stacked on mobile, side-by-side on desktop */}
        {isMobile ? (
          <div className="mb-6">
            {/* Centered avatar */}
            <div className="mb-5 flex flex-col items-center">
              <div
                style={dataColorStyle(avatarColor)}
                className="mb-2.5 flex h-16 w-16 items-center justify-center rounded-2xl bg-(--data-color) text-[22px] font-extrabold text-white transition-colors duration-200"
              >
                {displayName.trim() ? displayName.trim().split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase() : '?'}
              </div>
              {/* 8 swatches (20px) + 7 gaps (6px) = 202px: keep them on one row. */}
              <div className="flex max-w-[210px] flex-wrap justify-center gap-1.5">
                {PROJECT_COLORS.map((c, i) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Avatar colour ${i + 1} of ${PROJECT_COLORS.length}`}
                    aria-pressed={avatarColor === c}
                    onClick={() => setAvatarColor(c)}
                    style={dataColorStyle(c)}
                    className={cn(SWATCH_BASE, 'h-5 w-5 rounded-full', avatarColor === c ? SWATCH_SELECTED : SWATCH_IDLE)}
                  />
                ))}
              </div>
            </div>
            {/* Full-width name input */}
            <label className={cn(FIELD_LABEL, 'mb-1.5')}>Display name</label>
            <input
              type="text"
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              onFocus={() => setFocused('name')}
              onBlur={() => setFocused(null)}
              placeholder="Wale Johnson"
              className={cn(INPUT_BASE, focused === 'name' && INPUT_FOCUS)}
            />
          </div>
        ) : (
          <div className="mb-6 flex items-end gap-4">
            <div>
              <div
                style={dataColorStyle(avatarColor)}
                className="mb-2 flex h-16 w-16 items-center justify-center rounded-2xl bg-(--data-color) text-[22px] font-extrabold text-white transition-colors duration-200"
              >
                {displayName.trim() ? displayName.trim().split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase() : '?'}
              </div>
              <div className="flex max-w-[160px] flex-wrap justify-center gap-1.5">
                {PROJECT_COLORS.map((c, i) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Avatar colour ${i + 1} of ${PROJECT_COLORS.length}`}
                    aria-pressed={avatarColor === c}
                    onClick={() => setAvatarColor(c)}
                    style={dataColorStyle(c)}
                    className={cn(SWATCH_BASE, 'h-[18px] w-[18px] rounded-full', avatarColor === c ? SWATCH_SELECTED : SWATCH_IDLE)}
                  />
                ))}
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <label className={cn(FIELD_LABEL, 'mb-1.5')}>Display name</label>
              <input
                type="text"
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                onFocus={() => setFocused('name')}
                onBlur={() => setFocused(null)}
                placeholder="Wale Johnson"
                className={cn(INPUT_BASE, focused === 'name' && INPUT_FOCUS)}
              />
            </div>
          </div>
        )}

        <div className="mb-6">
          <label className={cn(FIELD_LABEL, 'mb-2')}>Your role</label>
          <div className="flex flex-wrap gap-2">
            {ROLE_OPTIONS.map(r => (
              <button
                key={r}
                onClick={() => setRole(r)}
                className={cn(
                  'cursor-pointer rounded-lg px-3.5 py-[7px] text-[13px] transition-all duration-150',
                  role === r ? 'border-[1.5px] border-primary bg-accent font-semibold text-accent-dark' : 'border border-border bg-card font-normal text-muted-foreground',
                )}
              >{r}</button>
            ))}
          </div>

          {/* "Other" custom role input */}
          {role === 'Other' && (
            <div className="mt-3 animate-[fadeSlideIn_0.2s_ease]">
              <input
                type="text"
                value={otherRole}
                onChange={e => setOtherRole(e.target.value)}
                onFocus={() => setFocused('otherRole')}
                onBlur={() => setFocused(null)}
                placeholder="Enter your role, e.g. Data Scientist"
                className={cn(INPUT_BASE, focused === 'otherRole' && INPUT_FOCUS)}
              />
              <p className="mt-1.5 text-xs text-ink-faint">Specify your role so we can tailor the experience for you.</p>
            </div>
          )}
        </div>
      </>
    );
  }

  function renderProjectStep() {
    return (
      <>
        <div className={cn(STEP_ICON_BOX, 'bg-[rgba(8,145,178,0.1)]')}>
          <Briefcase size={24} className="text-teal" />
        </div>
        <h2 className={cn(STEP_HEADING, isMobile ? 'text-[22px]' : 'text-[28px]')}>Create your first project</h2>
        <p className={cn(STEP_INTRO, isMobile ? 'mb-6 text-sm' : 'mb-8 text-[15px]')}>Projects are where your tasks live. Name it something meaningful to your team.</p>

        <div className="mb-5">
          <label className={cn(FIELD_LABEL, 'mb-1.5')}>Project name</label>
          <input
            type="text"
            value={projectName}
            onChange={e => setProjectName(e.target.value)}
            onFocus={() => setFocused('pname')}
            onBlur={() => setFocused(null)}
            placeholder="e.g. Website Redesign"
            className={cn(INPUT_BASE, focused === 'pname' && INPUT_FOCUS)}
          />
        </div>

        <div className="mb-5">
          <label className={cn(FIELD_LABEL, 'mb-2')}>Project color</label>
          <div className="flex flex-wrap gap-2.5">
            {PROJECT_COLORS.map((c, i) => (
              <button
                key={c}
                type="button"
                aria-label={`Project colour ${i + 1} of ${PROJECT_COLORS.length}`}
                aria-pressed={projectColor === c}
                onClick={() => setProjectColor(c)}
                style={dataColorStyle(c)}
                className={cn(SWATCH_BASE, 'h-8 w-8 rounded-[10px]', projectColor === c ? SWATCH_SELECTED_THICK : SWATCH_IDLE)}
              />
            ))}
          </div>
        </div>

        <div className="mb-5">
          <label className={cn(FIELD_LABEL, 'mb-1.5')}>Description <span className="font-normal text-ink-faint">(optional)</span></label>
          <textarea
            value={projectDesc}
            onChange={e => setProjectDesc(e.target.value)}
            onFocus={() => setFocused('pdesc')}
            onBlur={() => setFocused(null)}
            placeholder="Briefly describe what this project is about..."
            rows={3}
            className={cn(INPUT_BASE, 'min-h-[80px] resize-y', focused === 'pdesc' && INPUT_FOCUS)}
          />
        </div>

        {/* Preview card */}
        {projectName.trim() && (
          <div className="flex items-center gap-3.5 rounded-xl border border-border bg-card p-4">
            <div
              style={dataColorStyle(projectColor)}
              className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-(--data-color)"
            >
              <Briefcase size={18} color="#FFFFFF" />
            </div>
            <div>
              <div className="text-[15px] font-bold text-foreground">{projectName.trim()}</div>
              {projectDesc.trim() && <div className="mt-0.5 text-xs leading-tight text-muted-foreground">{projectDesc.trim()}</div>}
            </div>
          </div>
        )}
      </>
    );
  }

  function renderTeamStep() {
    return (
      <>
        <div className={cn(STEP_ICON_BOX, 'bg-[rgba(22,163,74,0.1)]')}>
          <Users size={24} className="text-green" />
        </div>
        <h2 className={cn(STEP_HEADING, isMobile ? 'text-[22px]' : 'text-[28px]')}>Invite your team</h2>
        <p className={cn(STEP_INTRO, isMobile ? 'mb-6 text-sm' : 'mb-8 text-[15px]')}>Invite teammates by email. They'll receive an invitation to join your workspace once you finish setup.</p>

        {/* Email input + add button */}
        <div className="mb-2 flex gap-2">
          <input
            type="email"
            value={inviteEmail}
            onChange={e => setInviteEmail(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addInviteEmail(); } }}
            placeholder="teammate@company.com"
            className={cn(INPUT_BASE, 'flex-1', focused === 'inviteEmail' && INPUT_FOCUS)}
            onFocus={() => setFocused('inviteEmail')}
            onBlur={() => setFocused(null)}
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
        {inviteError && (
          <div className="mb-2 text-xs text-red">{inviteError}</div>
        )}

        {/* List of invited emails */}
        {invitedMembers.size > 0 ? (
          <div className="flex flex-col gap-2">
            {[...invitedMembers].map(email => (
              <div
                key={email}
                className={cn(
                  'flex items-center gap-2.5 rounded-xl border border-border bg-card',
                  isMobile ? 'px-3 py-2.5' : 'px-4 py-3',
                )}
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-accent text-primary">
                  <Users size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-foreground">{email}</div>
                  <div className="text-xs text-muted-foreground">Invitation will be sent</div>
                </div>
                <button
                  onClick={() => removeInviteEmail(email)}
                  className="flex cursor-pointer border-0 bg-transparent p-1 text-muted-foreground"
                  title="Remove"
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
            No invitations yet. Add emails above to invite your team — you can also do this later.
          </div>
        )}

        {invitedMembers.size > 0 && (
          <div className="mt-4 flex items-center gap-2 rounded-btn bg-green-soft px-3.5 py-2.5 text-[13px] font-semibold text-[#166534]">
            <Users size={15} /> {invitedMembers.size} invitation{invitedMembers.size > 1 ? 's' : ''} ready to send
          </div>
        )}
      </>
    );
  }

  function renderPrefsStep() {
    return (
      <>
        <div className={cn(STEP_ICON_BOX, 'bg-[rgba(124,58,237,0.1)]')}>
          <Palette size={24} className="text-purple" />
        </div>
        <h2 className={cn(STEP_HEADING, isMobile ? 'text-[22px]' : 'text-[28px]')}>Customize your experience</h2>
        <p className={cn(STEP_INTRO, isMobile ? 'mb-6 text-sm' : 'mb-8 text-[15px]')}>Tailor Swifter Manager to how you work best.</p>

        {/* Default view */}
        <div className="mb-7">
          <label className={cn(FIELD_LABEL, 'mb-2.5')}>Default view when opening a project</label>
          <div className={cn('grid gap-2', isMobile ? 'grid-cols-2' : 'grid-cols-3')}>
            {VIEW_OPTIONS.map(v => {
              const Icon = v.icon;
              const active = defaultView === v.id;
              return (
                <button
                  key={v.id}
                  onClick={() => setDefaultView(v.id)}
                  className={cn(
                    'flex cursor-pointer flex-col items-center gap-1.5 rounded-xl px-2 py-3.5 transition-all duration-150',
                    active ? 'border-[1.5px] border-primary bg-accent' : 'border border-border bg-card',
                  )}
                >
                  <Icon size={20} className={active ? 'text-primary' : 'text-muted-foreground'} />
                  <span className={cn('text-xs', active ? 'font-semibold text-accent-dark' : 'font-normal text-muted-foreground')}>{v.label}</span>
                  <span className="text-[10px] text-ink-faint">{v.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Theme */}
        <div className="mb-6">
          <label className={cn(FIELD_LABEL, 'mb-2.5')}>Theme preference</label>
          <div className="flex gap-2.5">
            {(['light', 'dark', 'system'] as const).map(t => (
              <button
                key={t}
                onClick={() => setThemeChoice(t)}
                className={cn(
                  'flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-btn px-4 py-3 transition-all duration-150',
                  themeChoice === t ? 'border-[1.5px] border-primary bg-accent' : 'border border-border bg-card',
                )}
              >
                <span className={cn('text-sm capitalize', themeChoice === t ? 'font-semibold text-accent-dark' : 'font-normal text-muted-foreground')}>{t}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Notifications */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-foreground">Enable notifications</div>
            <div className="text-xs text-muted-foreground">Get notified about task updates, mentions, and deadlines</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enableNotifs}
            aria-label="Enable notifications"
            onClick={() => setEnableNotifs(v => !v)}
            className={cn(
              'relative h-[26px] w-12 shrink-0 cursor-pointer rounded-full border-0 p-0 transition-colors duration-200',
              enableNotifs ? 'bg-primary' : 'bg-border',
            )}
          >
            <div className={cn(
              'absolute top-[3px] h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.15)] transition-[left] duration-200',
              enableNotifs ? 'left-[25px]' : 'left-[3px]',
            )} />
          </button>
        </div>
      </>
    );
  }
}
