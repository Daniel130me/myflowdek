'use client';

import React, { useState, useCallback, useEffect, useId } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, ArrowRight, Layers, BarChart3, Users, Zap, ChevronRight, Sparkles, LogOut } from 'lucide-react';
import { routes } from '@/shared/navigation/routes';
import { AuthPageSkeleton } from '@/components/ui/skeleton';
import { IS_DEMO_ENV } from '@/lib/auth.constants';
import { passwordSchema, PASSWORD_POLICY_HINT } from '@/lib/password-policy';
import { cn } from '@/lib/utils';
import { DEFAULT_ACCOUNT_FOCUS, type AccountFocus } from '@/shared/account/account-focus';
import { TWO_FACTOR_SIGN_IN_ERRORS } from '@/shared/auth/two-factor';

export type AuthMode = 'signin' | 'signup';

interface LoginPageProps {
  /** `name` (and `focus`) are only sent on sign-up; `twoFactorCode` on the second sign-in step. */
  onLogin: (email: string, password: string, name?: string, focus?: AccountFocus, twoFactorCode?: string) => Promise<{ ok: boolean; error?: string }>;
  onDemoLogin: () => Promise<{ ok: boolean; error?: string }>;
  onLogout?: () => void;
  hasExistingSession?: boolean;
  /** Which form to show first, so marketing links can deep-link to sign-up (`/login?mode=signup`). */
  initialMode?: AuthMode;
  /** Which sign-up choice starts selected (`?as=freelancer` picks freelance work). */
  initialFocus?: AccountFocus;
  /**
   * Starts "Continue with Google"; absent when Google sign-in isn't set up,
   * which hides the button. Sign-up passes the chosen focus.
   */
  onGoogle?: (mode: AuthMode, focus: AccountFocus) => void;
  /** An error to show on arrival, e.g. a refused Google sign-in (?error=). */
  initialError?: string | null;
}

const FEATURES = [
  { icon: Layers, title: 'Smart Projects', desc: 'Organize work across portfolios, projects, and tasks with full hierarchy support.' },
  { icon: BarChart3, title: 'Real-time Dashboards', desc: 'Track progress, workloads, and deadlines with live-updating visual reports.' },
  { icon: Users, title: 'Team Collaboration', desc: 'Built-in comments, mentions, file sharing, and activity feeds.' },
  { icon: Zap, title: 'Every View You Need', desc: 'Board, timeline, sheet and calendar on the same project, plus a RAID log.' },
];

/** Shared text-input classes; the focus ring is React-state driven (`focused`),
 *  not CSS :focus, so callers merge `INPUT_FOCUS` conditionally via cn(). */
const INPUT_BASE = 'w-full rounded-btn border border-border bg-card px-3.5 py-3 text-sm text-foreground outline-none transition-[border-color,box-shadow] duration-200';
const INPUT_FOCUS = 'border-primary shadow-[0_0_0_3px_rgba(254,128,41,0.12)]';

/** White "Continue with Google" button, following Google's sign-in button guidance. */
const GOOGLE_BUTTON_BASE = 'flex w-full min-h-11 items-center justify-center gap-2.5 rounded-btn border border-border bg-white py-3 text-sm font-semibold text-[#1F1F1F] transition duration-200 hover:bg-[#F8F8F8]';
const DEMO_BUTTON_BASE = 'flex w-full items-center justify-center gap-2 rounded-btn bg-primary py-3 text-sm font-bold text-white transition duration-200';
const SUBMIT_BUTTON_BASE = 'flex w-full items-center justify-center gap-2 rounded-btn bg-sidebar py-3 text-sm font-bold text-white transition-opacity duration-200';
const ERROR_BOX = 'rounded-lg bg-red-soft px-3 py-2 text-[13px] text-red';
const RESEND_BUTTON = 'mt-1.5 block border-0 bg-transparent p-0 text-xs font-bold text-primary';
const MODE_TOGGLE_BUTTON = 'inline-flex cursor-pointer items-center whitespace-nowrap border-0 bg-transparent p-0 text-[13px] font-bold text-primary';
const FORGOT_BUTTON = 'cursor-pointer border-0 bg-transparent p-0 text-xs text-primary';
const EYE_TOGGLE = 'absolute right-3 top-1/2 flex -translate-y-1/2 cursor-pointer border-0 bg-transparent p-0 text-ink-faint';
const LABEL_BLOCK = 'block text-[13px] font-semibold text-foreground';
const FIELD_HINT = 'mt-1.5 text-xs leading-snug text-ink-faint';

/**
 * The two sign-up paths. Freelancers get a guided profile setup instead of a
 * workspace; teams keep the workspace setup. Labels say what each one gets.
 */
const FOCUS_OPTIONS: ReadonlyArray<{ value: AccountFocus; title: string; detail: string }> = [
  { value: 'TEAM', title: 'Run projects with my team', detail: 'Create a workspace, plan projects and hire freelancers when you need them.' },
  { value: 'FREELANCE', title: 'Find freelance work', detail: 'Set up a professional profile, get hired and get paid. No workspace needed.' },
];
const FOCUS_OPTION_BASE = 'flex min-h-11 cursor-pointer flex-col gap-0.5 rounded-btn border px-3.5 py-3 text-left transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40';
const FOCUS_OPTION_ON = 'border-2 border-primary bg-accent';
const FOCUS_OPTION_OFF = 'border-border bg-card hover:bg-secondary';

/**
 * Per-breakpoint spacing for the shared form panel. The three layouts only
 * differ in rhythm, so they pass a density instead of duplicating markup.
 */
type Density = 'compact' | 'regular' | 'roomy';
const DENSITY: Record<Density, {
  heading: string; subtitle: string; demo: string; divider: string; form: string;
  labelGap: string; submit: string; toggle: string; legalTop: number;
}> = {
  compact: { heading: 'text-[22px]', subtitle: 'mb-5 text-[13px] leading-snug', demo: 'mb-3.5 px-4', divider: 'mb-4.5 gap-2.5', form: 'gap-3', labelGap: 'mb-[5px]', submit: 'mt-0.5 px-4', toggle: 'mt-5', legalTop: 14 },
  regular: { heading: 'text-2xl', subtitle: 'mb-6 text-sm', demo: 'mb-4 px-5', divider: 'mb-5.5 gap-3', form: 'gap-3.5', labelGap: 'mb-[6px]', submit: 'mt-0.5 px-5', toggle: 'mt-5.5', legalTop: 16 },
  roomy: { heading: 'text-[26px]', subtitle: 'mb-8 text-sm', demo: 'mb-4 px-5', divider: 'mb-6 gap-3', form: 'gap-4', labelGap: 'mb-[6px]', submit: 'mt-1 px-5', toggle: 'mt-6', legalTop: 20 },
};

/**
 * Legal footer shared by all three auth layouts. Real links to the public
 * legal pages; they open in a new tab so an in-progress form is not lost.
 */
function AuthLegalLinks({ marginTop }: { marginTop: number }) {
  const linkClasses = 'font-semibold text-primary underline underline-offset-2';
  return (
    <p
      // dynamic value from props
      style={{ marginTop }}
      className="text-center text-[11px] leading-snug text-ink-faint"
    >
      By continuing, you agree to our{' '}
      <a href={routes.terms()} target="_blank" rel="noopener noreferrer" className={linkClasses}>
        Terms of Service
      </a>
      {' '}and{' '}
      <a href={routes.privacy()} target="_blank" rel="noopener noreferrer" className={linkClasses}>
        Privacy Policy
      </a>
    </p>
  );
}

function useWindowSize() {
  const [w, setW] = useState(0);
  useEffect(() => {
    const check = () => setW(window.innerWidth);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);
  return w;
}

/** Brand mark used on light backgrounds. */
function BrandMark({ size = 'md', onDark = false }: { size?: 'md' | 'lg'; onDark?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className={cn('flex items-center justify-center bg-primary', size === 'lg' ? 'h-9 w-9 rounded-btn' : 'h-8 w-8 rounded-lg')}>
        <Layers size={size === 'lg' ? 20 : 16} color="#FFFFFF" aria-hidden="true" />
      </div>
      <span className={cn('font-extrabold tracking-[-0.3px]', size === 'lg' ? 'text-[22px]' : 'text-lg', onDark ? 'text-white' : 'text-foreground')}>
        Swifter Manager
      </span>
    </div>
  );
}

function SignOutButton({ onLogout, className }: { onLogout: () => void; className: string }) {
  return (
    <button type="button" onClick={onLogout} className={className}>
      <LogOut size={14} aria-hidden="true" /> Sign out
    </button>
  );
}

/** Google's "G" mark, drawn inline so the button needs no external image. */
function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

interface AuthFormPanelProps {
  density: Density;
  /** Show the brand mark above the heading (layouts without a branding panel beside the form). */
  showBrand: boolean;
  onLogin: LoginPageProps['onLogin'];
  onDemoLogin: LoginPageProps['onDemoLogin'];
  initialMode: AuthMode;
  initialFocus: AccountFocus;
  onGoogle?: LoginPageProps['onGoogle'];
  initialError?: string | null;
}

/**
 * The sign-in / sign-up form. One implementation shared by every breakpoint,
 * so labels, validation and error handling cannot drift between layouts.
 */
function AuthFormPanel({ density, showBrand, onLogin, onDemoLogin, initialMode, initialFocus, onGoogle, initialError }: AuthFormPanelProps) {
  const router = useRouter();
  const d = DENSITY[density];
  const fieldId = useId();
  const ids = {
    name: `${fieldId}-name`,
    email: `${fieldId}-email`,
    password: `${fieldId}-password`,
    passwordHint: `${fieldId}-password-hint`,
    code: `${fieldId}-code`,
    codeHint: `${fieldId}-code-hint`,
    error: `${fieldId}-error`,
  };

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [focus, setFocus] = useState<AccountFocus>(initialFocus);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [focused, setFocused] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError ?? '');
  const [googleStarting, setGoogleStarting] = useState(false);
  // Two-step sign-in: shown once the server says the password was right and a code is needed.
  const [needsCode, setNeedsCode] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  // Set when the server enforces email verification: shows a resend action
  // instead of a dead-end message.
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resendSent, setResendSent] = useState(false);

  const handleResendVerification = useCallback(async () => {
    if (!unverifiedEmail || resendSent) return;
    try {
      await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: unverifiedEmail }),
      });
    } catch {
      // Enumeration-safe endpoint: always behaves the same. Show "sent".
    } finally {
      setResendSent(true);
    }
  }, [unverifiedEmail, resendSent]);

  /**
   * Client-side checks mirror the server: sign-up uses the shared password
   * policy (so users see the real rule before submitting), sign-in only
   * requires a value (existing passwords may predate the current policy).
   */
  const validate = useCallback((): string | null => {
    if (mode === 'signup' && !name.trim()) return 'Name is required';
    if (!email.trim()) return 'Email is required';
    if (!password) return 'Password is required';
    if (needsCode && !twoFactorCode.trim()) return 'Enter the code from your authenticator app';
    if (mode === 'signup') {
      const parsed = passwordSchema.safeParse(password);
      if (!parsed.success) return parsed.error.issues[0]?.message ?? PASSWORD_POLICY_HINT;
    }
    return null;
  }, [mode, name, email, password, needsCode, twoFactorCode]);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setUnverifiedEmail(null);
    setResendSent(false);
    const validationError = validate();
    if (validationError) { setError(validationError); return; }
    setLoading(true);
    try {
      const result = mode === 'signup'
        ? await onLogin(email.trim(), password, name.trim(), focus)
        : await onLogin(email.trim(), password, undefined, undefined, needsCode ? twoFactorCode.trim() : undefined);
      if (!result?.ok) {
        if (result?.error === TWO_FACTOR_SIGN_IN_ERRORS.REQUIRED) {
          setNeedsCode(true);
        } else if (result?.error === TWO_FACTOR_SIGN_IN_ERRORS.INVALID) {
          setTwoFactorCode('');
          setError("That code didn't work. Use the newest code from your app, or one of your backup codes.");
        } else if (result?.error === 'EMAIL_NOT_VERIFIED') {
          setUnverifiedEmail(email.trim());
          setError('Please verify your email address before signing in.');
        } else {
          setError(result?.error || 'Authentication failed');
        }
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [validate, email, password, name, mode, focus, onLogin, needsCode, twoFactorCode]);

  const handleDemo = useCallback(async () => {
    setLoading(true);
    try {
      const result = await onDemoLogin();
      if (!result?.ok) setError(result?.error || 'Demo login failed');
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [onDemoLogin]);

  /** Leaves for Google's own sign-in page; the page reloads on return. */
  const handleGoogle = useCallback(() => {
    if (!onGoogle) return;
    setError('');
    setGoogleStarting(true);
    onGoogle(mode, focus);
  }, [onGoogle, mode, focus]);

  const toggleMode = () => {
    setMode(m => (m === 'signin' ? 'signup' : 'signin'));
    setError('');
    setNeedsCode(false);
    setTwoFactorCode('');
    setUnverifiedEmail(null);
  };

  return (
    <>
      {showBrand && <div className="mb-5"><BrandMark /></div>}

      <h2 className={cn('mb-1.5 font-extrabold tracking-[-0.3px]', d.heading)}>
        {mode === 'signin' ? 'Welcome back' : 'Create your account'}
      </h2>
      <p className={cn('text-muted-foreground', d.subtitle)}>
        {mode === 'signin' ? 'Sign in to your workspace to continue' : 'Get started with Swifter Manager in seconds'}
      </p>

      {/* Demo sign-in is dev-only: its credentials ship in the client bundle.
          The "or continue with email" divider only makes sense beside it. */}
      {IS_DEMO_ENV && (
        <>
          <button
            type="button"
            onClick={handleDemo}
            disabled={loading}
            className={cn(DEMO_BUTTON_BASE, d.demo, loading ? 'cursor-wait opacity-70' : 'cursor-pointer')}
          >
            <Sparkles size={16} aria-hidden="true" />
            {loading ? 'Signing in…' : 'Try demo workspace'}
          </button>
          <div className={cn('flex items-center', d.divider)}>
            <div className="h-px flex-1 bg-border" />
            <span className="whitespace-nowrap text-[11px] uppercase tracking-[0.5px] text-ink-faint">or continue with email</span>
            <div className="h-px flex-1 bg-border" />
          </div>
        </>
      )}

      {/* The sign-up choice comes first so Google sign-up keeps it too. */}
      {mode === 'signup' && (
        <fieldset className={cn('m-0 flex flex-col gap-2 border-0 p-0', d.divider)}>
          <legend className={cn(LABEL_BLOCK, d.labelGap, 'p-0')}>What brings you to Swifter Manager?</legend>
          {FOCUS_OPTIONS.map(option => (
            <label key={option.value} className={cn(FOCUS_OPTION_BASE, focus === option.value ? FOCUS_OPTION_ON : FOCUS_OPTION_OFF)}>
              <input
                type="radio"
                name={`${fieldId}-focus`}
                value={option.value}
                checked={focus === option.value}
                onChange={() => setFocus(option.value)}
                className="sr-only"
              />
              <span className="text-sm font-bold text-foreground">{option.title}</span>
              <span className="text-xs leading-snug text-muted-foreground">{option.detail}</span>
            </label>
          ))}
        </fieldset>
      )}

      {onGoogle && (
        <>
          <button
            type="button"
            onClick={handleGoogle}
            disabled={loading || googleStarting}
            className={cn(GOOGLE_BUTTON_BASE, d.demo, loading || googleStarting ? 'cursor-wait opacity-70' : 'cursor-pointer')}
          >
            <GoogleMark />
            {googleStarting ? 'Opening Google…' : mode === 'signin' ? 'Sign in with Google' : 'Sign up with Google'}
          </button>
          <div className={cn('flex items-center', d.divider)}>
            <div className="h-px flex-1 bg-border" />
            <span className="whitespace-nowrap text-[11px] uppercase tracking-[0.5px] text-ink-faint">or use your email</span>
            <div className="h-px flex-1 bg-border" />
          </div>
        </>
      )}

      <form onSubmit={handleSubmit} noValidate className={cn('flex flex-col', d.form)}>
        {mode === 'signup' && (
          <div>
            <label htmlFor={ids.name} className={cn(LABEL_BLOCK, d.labelGap)}>Full name</label>
            <input
              id={ids.name}
              type="text"
              placeholder="e.g. Wale Johnson"
              value={name}
              onChange={e => setName(e.target.value)}
              onFocus={() => setFocused('name')}
              onBlur={() => setFocused(null)}
              className={cn(INPUT_BASE, focused === 'name' && INPUT_FOCUS)}
              autoComplete="name"
            />
          </div>
        )}

        <div>
          <label htmlFor={ids.email} className={cn(LABEL_BLOCK, d.labelGap)}>Email address</label>
          <input
            id={ids.email}
            type="email"
            inputMode="email"
            placeholder="you@company.com"
            value={email}
            // A different account may not use two-step sign-in: ask the server again.
            onChange={e => { setEmail(e.target.value); setNeedsCode(false); setTwoFactorCode(''); }}
            onFocus={() => setFocused('email')}
            onBlur={() => setFocused(null)}
            className={cn(INPUT_BASE, focused === 'email' && INPUT_FOCUS)}
            autoComplete="email"
          />
        </div>

        <div>
          {/* The forgot link sits beside the label, never inside it: a button
              inside a <label> steals the label's accessible name. */}
          <div className={cn('flex items-center justify-between', d.labelGap)}>
            <label htmlFor={ids.password} className={LABEL_BLOCK}>Password</label>
            {mode === 'signin' && (
              <button type="button" onClick={() => router.push(routes.forgotPassword())} className={FORGOT_BUTTON}>
                Forgot password?
              </button>
            )}
          </div>
          <div className="relative">
            <input
              id={ids.password}
              type={showPw ? 'text' : 'password'}
              placeholder={mode === 'signup' ? 'Create a password' : 'Enter your password'}
              value={password}
              onChange={e => { setPassword(e.target.value); setNeedsCode(false); setTwoFactorCode(''); }}
              onFocus={() => setFocused('password')}
              onBlur={() => setFocused(null)}
              className={cn(INPUT_BASE, 'pr-11', focused === 'password' && INPUT_FOCUS)}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              aria-describedby={mode === 'signup' ? ids.passwordHint : undefined}
            />
            <button
              type="button"
              onClick={() => setShowPw(v => !v)}
              className={EYE_TOGGLE}
              aria-label={showPw ? 'Hide password' : 'Show password'}
              aria-pressed={showPw}
            >
              {showPw ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            </button>
          </div>
          {mode === 'signup' && <p id={ids.passwordHint} className={FIELD_HINT}>{PASSWORD_POLICY_HINT}</p>}
        </div>

        {mode === 'signin' && needsCode && (
          <div>
            <label htmlFor={ids.code} className={cn(LABEL_BLOCK, d.labelGap)}>Code from your authenticator app</label>
            <input
              id={ids.code}
              type="text"
              inputMode="text"
              autoComplete="one-time-code"
              autoFocus
              placeholder="123456"
              maxLength={32}
              value={twoFactorCode}
              onChange={e => setTwoFactorCode(e.target.value)}
              onFocus={() => setFocused('code')}
              onBlur={() => setFocused(null)}
              className={cn(INPUT_BASE, focused === 'code' && INPUT_FOCUS)}
              aria-describedby={ids.codeHint}
            />
            <p id={ids.codeHint} className={FIELD_HINT}>Two-step sign-in is on for this account. No phone? Enter one of your backup codes.</p>
          </div>
        )}

        {error && (
          <div id={ids.error} role="alert" className={ERROR_BOX}>
            {error}
            {unverifiedEmail && (
              <button
                type="button"
                onClick={handleResendVerification}
                className={cn(RESEND_BUTTON, resendSent ? 'cursor-default' : 'cursor-pointer')}
              >
                {resendSent ? 'Verification email sent. Check your inbox.' : 'Resend verification email'}
              </button>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className={cn(SUBMIT_BUTTON_BASE, d.submit, loading ? 'cursor-wait opacity-70' : 'cursor-pointer')}
        >
          {loading ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          {!loading && <ArrowRight size={16} aria-hidden="true" />}
        </button>
      </form>

      <p className={cn('text-center text-[13px] text-muted-foreground', d.toggle)}>
        {mode === 'signin' ? "Don't have an account?" : 'Already have an account?'}
        {' '}
        <button type="button" onClick={toggleMode} className={MODE_TOGGLE_BUTTON}>
          {mode === 'signin' ? 'Sign up' : 'Sign in'}
          <ChevronRight size={13} className="ml-0.5" aria-hidden="true" />
        </button>
      </p>

      <AuthLegalLinks marginTop={d.legalTop} />
    </>
  );
}

export function LoginPage({ onLogin, onDemoLogin, onLogout, hasExistingSession, initialMode = 'signin', initialFocus = DEFAULT_ACCOUNT_FOCUS, onGoogle, initialError }: LoginPageProps) {
  const viewportWidth = useWindowSize();
  const isMobile = viewportWidth < 768;
  const isTablet = viewportWidth >= 768 && viewportWidth < 1024;
  const showSignOut = Boolean(hasExistingSession && onLogout);
  const panelProps = { onLogin, onDemoLogin, initialMode, initialFocus, onGoogle, initialError };

  // `useWindowSize` starts at 0, so the server render and hydration would pick
  // the MOBILE layout and then flip. Hold the skeleton until width is known.
  if (viewportWidth === 0) {
    return <AuthPageSkeleton />;
  }

  // ---- MOBILE LAYOUT (< 768px) ----
  if (isMobile) {
    return (
      <div className="relative flex min-h-dvh w-full flex-col justify-center bg-card px-5 py-10 text-foreground">
        {showSignOut && onLogout && (
          <SignOutButton
            onLogout={onLogout}
            className="absolute top-4 right-4 flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-transparent px-3 py-1.5 text-[13px] text-muted-foreground"
          />
        )}
        <div className="mx-auto w-full max-w-[420px]">
          <AuthFormPanel density="compact" showBrand {...panelProps} />
        </div>
      </div>
    );
  }

  // ---- TABLET LAYOUT (768–1023px): branding header + form below ----
  if (isTablet) {
    return (
      <div className="relative flex min-h-dvh w-full flex-col overflow-auto text-foreground">
        {showSignOut && onLogout && (
          <SignOutButton
            onLogout={onLogout}
            className="absolute top-4 right-4 z-10 flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3.5 py-1.5 text-[13px] text-white"
          />
        )}

        <div className="relative overflow-hidden bg-linear-to-br from-[#1F2124] to-[#2D2F33] px-8 py-9">
          <div className="pointer-events-none absolute -top-10 -right-10 h-[180px] w-[180px] rounded-full bg-[radial-gradient(circle,rgba(254,128,41,0.15)_0%,transparent_70%)]" />
          <div className="relative mb-6"><BrandMark onDark /></div>
          <h1 className="relative mb-2.5 max-w-[460px] text-[26px] font-extrabold leading-tight tracking-[-0.4px] text-white">
            Manage projects with <span className="text-primary">clarity and speed</span>
          </h1>
          <p className="relative mb-6 max-w-[420px] text-sm leading-snug text-white/55">
            The all-in-one workspace for teams who ship. Plan timelines, track progress, and collaborate — all in one place.
          </p>
          <div className="relative grid grid-cols-2 gap-3.5">
            {FEATURES.map(f => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="flex items-start gap-2.5">
                  <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg bg-[rgba(254,128,41,0.12)]">
                    <Icon size={16} className="text-primary" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="mb-0.5 text-[13px] font-bold text-white">{f.title}</div>
                    <div className="text-xs leading-tight text-white/45">{f.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-center bg-card p-8">
          <div className="mx-auto w-full max-w-[400px]">
            <AuthFormPanel density="regular" showBrand={false} {...panelProps} />
          </div>
        </div>
      </div>
    );
  }

  // ---- DESKTOP LAYOUT (≥ 1024px): branding panel + form panel ----
  return (
    <div className="flex min-h-dvh w-full text-foreground">
      <div className="relative flex flex-1 flex-col justify-center overflow-hidden bg-linear-to-br from-[#1F2124] via-[#2D2F33] to-[#3A3C41] px-14 py-12">
        <div className="pointer-events-none absolute -top-20 -right-20 h-[320px] w-[320px] rounded-full bg-[radial-gradient(circle,rgba(254,128,41,0.15)_0%,transparent_70%)]" />
        <div className="pointer-events-none absolute -bottom-[60px] -left-[60px] h-[240px] w-[240px] rounded-full bg-[radial-gradient(circle,rgba(8,145,178,0.12)_0%,transparent_70%)]" />
        <div className="pointer-events-none absolute top-[40%] right-[10%] h-[180px] w-[180px] rounded-full bg-[radial-gradient(circle,rgba(124,58,237,0.08)_0%,transparent_70%)]" />

        <div className="mb-12"><BrandMark size="lg" onDark /></div>
        <h1 className="mb-4 max-w-[440px] text-4xl font-extrabold leading-[1.15] tracking-[-0.5px] text-white">
          Manage projects with
          <span className="text-primary"> clarity and speed</span>
        </h1>
        <p className="mb-10 max-w-[400px] text-[15px] leading-[1.6] text-white/60">
          The all-in-one workspace for teams who ship. Plan timelines, track progress, and collaborate — all in one place.
        </p>
        <div className="flex flex-col gap-5">
          {FEATURES.map(f => (
            <div key={f.title} className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-[rgba(254,128,41,0.12)]">
                <f.icon size={18} className="text-primary" aria-hidden="true" />
              </div>
              <div>
                <div className="mb-0.5 text-sm font-bold text-white">{f.title}</div>
                <div className="text-[13px] leading-snug text-white/50">{f.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="relative flex flex-1 flex-col items-center justify-center bg-card p-12">
        {showSignOut && onLogout && (
          <SignOutButton
            onLogout={onLogout}
            className="absolute top-6 right-6 flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-transparent px-3.5 py-1.5 text-[13px] text-muted-foreground"
          />
        )}
        <div className="w-full max-w-[380px]">
          <AuthFormPanel density="roomy" showBrand {...panelProps} />
        </div>
      </div>
    </div>
  );
}
