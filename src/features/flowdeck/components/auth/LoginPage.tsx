'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, ArrowRight, Layers, BarChart3, Users, Zap, ChevronRight, Sparkles, LogOut } from 'lucide-react';
import { routes } from '@/shared/navigation/routes';
import { AuthPageSkeleton } from '@/components/ui/skeleton';
import { IS_DEMO_ENV } from '@/lib/auth.constants';
import { cn } from '@/lib/utils';

interface LoginPageProps {
  onLogin: (email: string, password: string, name?: string) => Promise<{ ok: boolean; error?: string }>;
  onDemoLogin: () => Promise<{ ok: boolean; error?: string }>;
  onLogout?: () => void;
  hasExistingSession?: boolean;
}

const FEATURES = [
  { icon: Layers, title: 'Smart Projects', desc: 'Organize work across portfolios, projects, and tasks with full hierarchy support.' },
  { icon: BarChart3, title: 'Real-time Dashboards', desc: 'Track progress, workloads, and deadlines with live-updating visual reports.' },
  { icon: Users, title: 'Team Collaboration', desc: 'Built-in comments, mentions, file sharing, and activity feeds.' },
  { icon: Zap, title: '13 Powerful Views', desc: 'Timeline, Board, Sheet, Calendar, Gantt, RAID log, and more.' },
];

/* Decorative social-proof avatar chips — fixed brand colors on the dark
   branding panel (not theme tokens; the panel never changes with the theme). */
const SOCIAL_AVATAR_BG = ['bg-[#C2410C]', 'bg-[#0891B2]', 'bg-[#D97706]', 'bg-[#16A34A]'];

/** Shared text-input classes; the focus ring is React-state driven (`focused`),
 *  not CSS :focus, so callers merge `INPUT_FOCUS` conditionally via cn(). */
const INPUT_BASE = 'w-full rounded-btn border border-border bg-card px-3.5 py-3 text-sm text-foreground outline-none transition-[border-color,box-shadow] duration-200';
const INPUT_FOCUS = 'border-primary shadow-[0_0_0_3px_rgba(254,128,41,0.12)]';

/** Shared button class fragments (mobile / tablet / desktop variants below). */
const DEMO_BUTTON_BASE = 'flex w-full items-center justify-center gap-2 rounded-btn bg-primary py-3 text-sm font-bold text-white transition duration-200';
const SUBMIT_BUTTON_BASE = 'flex w-full items-center justify-center gap-2 rounded-btn bg-sidebar py-3 text-sm font-bold text-white transition-opacity duration-200';
const ERROR_BOX = 'rounded-lg bg-red-soft px-3 py-2 text-[13px] text-red';
const RESEND_BUTTON = 'mt-1.5 block border-0 bg-transparent p-0 text-xs font-bold text-primary';
const MODE_TOGGLE_BUTTON = 'cursor-pointer border-0 bg-transparent p-0 text-[13px] font-bold text-primary';
const FORGOT_BUTTON = 'cursor-pointer border-0 bg-transparent p-0 text-xs text-primary';
const EYE_TOGGLE = 'absolute right-3 top-1/2 flex -translate-y-1/2 cursor-pointer border-0 bg-transparent p-0 text-ink-faint';
const LABEL_BLOCK = 'block text-[13px] font-semibold text-foreground';
const LABEL_ROW = 'flex items-center justify-between';

/**
 * Legal footer shared by all three auth layouts (mobile / tablet / desktop).
 *
 * Renders REAL links to the public legal pages — the audit flagged the
 * previous <span> placeholders as fake legal links (clickable-looking but
 * inert), which is a launch blocker. Links open in a new tab so an
 * in-progress sign-in / sign-up form is not lost.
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

export function LoginPage({ onLogin, onDemoLogin, onLogout, hasExistingSession }: LoginPageProps) {
  const router = useRouter();
  const viewportWidth = useWindowSize();
  const isMobile = viewportWidth < 768;
  const isTablet = viewportWidth >= 768 && viewportWidth < 1024;
  const isDesktop = viewportWidth >= 1024;

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [focused, setFocused] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Set when the server enforces email verification (H-19): shows a banner
  // with a resend action instead of a dead-end message.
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

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setUnverifiedEmail(null);
    setResendSent(false);
    if (!email.trim()) { setError('Email is required'); return; }
    if (mode === 'signup' && !name.trim()) { setError('Name is required'); return; }
    if (!password || password.length < 6) { setError('Password must be at least 6 characters'); return; }
    setLoading(true);
    try {
      const result = await onLogin(email.trim(), password, mode === 'signup' ? name.trim() : undefined);
      if (!result?.ok) {
        if (result?.error === 'EMAIL_NOT_VERIFIED') {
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
  }, [email, password, name, mode, onLogin]);

  const handleDemo = useCallback(async () => {
    setLoading(true);
    try {
      const result = await onDemoLogin();
      if (!result?.ok) {
        setError(result?.error || 'Demo login failed');
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [onDemoLogin]);

  // Wrong-layout flash guard (audit Table 4.1 — same finding as the product
  // shell): `useWindowSize` starts at 0, so the server and the hydration
  // commit render the MOBILE layout, which wide-screen visitors saw flip to
  // the desktop layout right after hydration. Hold the shared auth skeleton
  // until the real width is measured; `0` can never be a real innerWidth.
  if (viewportWidth === 0) {
    return <AuthPageSkeleton />;
  }

  // ---- MOBILE LAYOUT (< 768px) ----
  if (isMobile) {
    return (
      <div className="flex min-h-dvh w-full flex-col bg-card text-foreground">
        {hasExistingSession && onLogout && (
          <button
            onClick={onLogout}
            className="mx-4 mt-3 flex cursor-pointer items-center gap-1.5 self-end rounded-lg border border-border bg-transparent px-3.5 py-1.5 text-[13px] text-muted-foreground"
          >
            <LogOut size={14} /> Sign out
          </button>
        )}

        <div className="flex flex-1 flex-col justify-center px-5 pb-8">
          {/* Logo */}
          <div className="mb-7 flex items-center gap-2">
            <div className="flex h-[30px] w-[30px] items-center justify-center rounded-lg bg-primary">
              <Layers size={15} color="#FFFFFF" />
            </div>
            <span className="text-[17px] font-extrabold tracking-[-0.3px] text-foreground">FlowDeck</span>
          </div>

          <h2 className="mb-1.5 text-[22px] font-extrabold tracking-[-0.3px]">
            {mode === 'signin' ? 'Welcome back' : 'Create your account'}
          </h2>
          <p className="mb-5 text-[13px] leading-snug text-muted-foreground">
            {mode === 'signin'
              ? 'Sign in to your workspace to continue'
              : 'Get started with FlowDeck in seconds'}
          </p>

          {/* Demo button — dev-only: the credentials ship in the client
              bundle, so an ungated path is a public backdoor (audit H-18). */}
          {IS_DEMO_ENV && (
          <button
            onClick={handleDemo}
            disabled={loading}
            className={cn(DEMO_BUTTON_BASE, 'mb-3.5 px-4', loading ? 'cursor-wait opacity-70' : 'cursor-pointer')}
          >
            <Sparkles size={16} />
            {loading ? 'Signing in…' : 'Try demo workspace'}
          </button>
          )}

          {/* Divider */}
          <div className="mb-4.5 flex items-center gap-2.5">
            <div className="h-px flex-1 bg-border" />
            <span className="whitespace-nowrap text-[11px] uppercase tracking-[0.5px] text-ink-faint">or continue with email</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            {mode === 'signup' && (
              <div>
                <label className={cn(LABEL_BLOCK, 'mb-[5px]')}>Full name</label>
                <input
                  type="text"
                  placeholder="Wale Johnson"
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
              <label className={cn(LABEL_BLOCK, 'mb-[5px]')}>Email address</label>
              <input
                type="email"
                placeholder="you@company.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                onFocus={() => setFocused('email')}
                onBlur={() => setFocused(null)}
                className={cn(INPUT_BASE, focused === 'email' && INPUT_FOCUS)}
                autoComplete="email"
              />
            </div>

            <div>
              <label className={cn(LABEL_ROW, 'mb-[5px]')}>
                <span className="text-[13px] font-semibold text-foreground">Password</span>
                {mode === 'signin' && (
                  <button type="button" onClick={() => router.push(routes.forgotPassword())} className={FORGOT_BUTTON}>Forgot password?</button>
                )}
              </label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  onFocus={() => setFocused('password')}
                  onBlur={() => setFocused(null)}
                  className={cn(INPUT_BASE, 'pr-11', focused === 'password' && INPUT_FOCUS)}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                />
                <button
                  type="button"
                  onClick={() => setShowPw(v => !v)}
                  className={EYE_TOGGLE}
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && (
              <div className={ERROR_BOX}>
                {error}
                {unverifiedEmail && (
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    className={cn(RESEND_BUTTON, resendSent ? 'cursor-default' : 'cursor-pointer')}
                  >
                    {resendSent ? 'Verification email sent — check your inbox.' : 'Resend verification email'}
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className={cn(SUBMIT_BUTTON_BASE, 'mt-0.5 px-4', loading ? 'cursor-wait opacity-70' : 'cursor-pointer')}
            >
              {loading ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
              {!loading && <ArrowRight size={16} />}
            </button>
          </form>

          {/* Toggle mode */}
          <p className="mt-5 text-center text-[13px] text-muted-foreground">
            {mode === 'signin' ? "Don't have an account?" : 'Already have an account?'}
            {' '}
            <button
              onClick={() => { setMode(m => m === 'signin' ? 'signup' : 'signin'); setError(''); }}
              className={MODE_TOGGLE_BUTTON}
            >
              {mode === 'signin' ? 'Sign up' : 'Sign in'}
              <ChevronRight size={13} className="ml-0.5 align-middle" />
            </button>
          </p>

          {/* Terms — real links to the public legal pages */}
          <AuthLegalLinks marginTop={14} />
        </div>
      </div>
    );
  }

  // ---- TABLET LAYOUT (768–1023px) ----
  // Single column: dark branding header + white form below, scrollable
  if (isTablet) {
    return (
      <div className="flex min-h-dvh w-full flex-col overflow-auto text-foreground">
        {hasExistingSession && onLogout && (
          <button
            onClick={onLogout}
            className="absolute top-4 right-4 z-10 flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3.5 py-1.5 text-[13px] text-white"
          >
            <LogOut size={14} /> Sign out
          </button>
        )}

        {/* Dark branding header */}
        <div className="relative overflow-hidden bg-linear-to-br from-[#1F2124] to-[#2D2F33] px-8 py-9">
          {/* Decorative orb */}
          <div className="pointer-events-none absolute -top-10 -right-10 h-[180px] w-[180px] rounded-full bg-[radial-gradient(circle,rgba(254,128,41,0.15)_0%,transparent_70%)]" />

          <div className="relative mb-6 flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
              <Layers size={17} color="#FFFFFF" />
            </div>
            <span className="text-lg font-extrabold tracking-[-0.3px] text-white">FlowDeck</span>
          </div>

          <h1 className="relative mb-2.5 max-w-[460px] text-[26px] font-extrabold leading-tight tracking-[-0.4px] text-white">
            Manage projects with <span className="text-primary">clarity and speed</span>
          </h1>
          <p className="relative mb-6 max-w-[420px] text-sm leading-snug text-white/55">
            The all-in-one workspace for teams who ship. Plan timelines, track progress, and collaborate — all in one place.
          </p>

          {/* Feature grid: 2x2 */}
          <div className="relative grid grid-cols-2 gap-3.5">
            {FEATURES.map((f, i) => {
              const Icon = f.icon;
              return (
                <div key={i} className="flex items-start gap-2.5">
                  <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg bg-[rgba(254,128,41,0.12)]">
                    <Icon size={16} className="text-primary" />
                  </div>
                  <div className="min-w-0">
                    <div className="mb-0.5 text-[13px] font-bold text-white">{f.title}</div>
                    <div className="text-xs leading-tight text-white/45">{f.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Social proof */}
          <div className="relative mt-6 flex items-center gap-2.5">
            <div className="flex">
              {SOCIAL_AVATAR_BG.map((bg, i) => (
                <div key={i} className={cn('flex h-[26px] w-[26px] items-center justify-center rounded-full border-2 border-[#2D2F33] text-[9px] font-extrabold text-white', bg, i > 0 && '-ml-[7px]')}>
                  {['AC', 'TB', 'NE', 'SA'][i]}
                </div>
              ))}
            </div>
            <span className="text-xs text-white/45">Trusted by 2,000+ teams</span>
          </div>
        </div>

        {/* White form section */}
        <div className="flex flex-1 flex-col justify-center bg-card p-8">
          <div className="mx-auto w-full max-w-[400px]">
            <h2 className="mb-1.5 text-2xl font-extrabold tracking-[-0.3px]">
              {mode === 'signin' ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="mb-6 text-sm text-muted-foreground">
              {mode === 'signin'
                ? 'Sign in to your workspace to continue'
                : 'Get started with FlowDeck in seconds'}
            </p>

            {IS_DEMO_ENV && (
            <button
              onClick={handleDemo}
              disabled={loading}
              className={cn(DEMO_BUTTON_BASE, 'mb-4 px-5', loading ? 'cursor-wait opacity-70' : 'cursor-pointer')}
            >
              <Sparkles size={16} />
              {loading ? 'Signing in…' : 'Try demo workspace'}
            </button>
            )}

            <div className="mb-5.5 flex items-center gap-3">
              <div className="h-px flex-1 bg-border" />
              <span className="text-[11px] uppercase tracking-[0.5px] text-ink-faint">or continue with email</span>
              <div className="h-px flex-1 bg-border" />
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
              {mode === 'signup' && (
                <div>
                  <label className={cn(LABEL_BLOCK, 'mb-[6px]')}>Full name</label>
                  <input
                    type="text" placeholder="Wale Johnson" value={name}
                    onChange={e => setName(e.target.value)}
                    onFocus={() => setFocused('name')} onBlur={() => setFocused(null)}
                    className={cn(INPUT_BASE, focused === 'name' && INPUT_FOCUS)}
                    autoComplete="name"
                  />
                </div>
              )}

              <div>
                <label className={cn(LABEL_BLOCK, 'mb-[6px]')}>Email address</label>
                <input
                  type="email" placeholder="you@company.com" value={email}
                  onChange={e => setEmail(e.target.value)}
                  onFocus={() => setFocused('email')} onBlur={() => setFocused(null)}
                  className={cn(INPUT_BASE, focused === 'email' && INPUT_FOCUS)}
                  autoComplete="email"
                />
              </div>

              <div>
                <label className={cn(LABEL_ROW, 'mb-[6px]')}>
                  <span className="text-[13px] font-semibold text-foreground">Password</span>
                  {mode === 'signin' && (
                    <button type="button" onClick={() => router.push(routes.forgotPassword())} className={FORGOT_BUTTON}>Forgot password?</button>
                  )}
                </label>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'} placeholder="••••••••" value={password}
                    onChange={e => setPassword(e.target.value)}
                    onFocus={() => setFocused('password')} onBlur={() => setFocused(null)}
                    className={cn(INPUT_BASE, 'pr-11', focused === 'password' && INPUT_FOCUS)}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  />
                  <button type="button" onClick={() => setShowPw(v => !v)} className={EYE_TOGGLE}>
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {error && (
                <div className={ERROR_BOX}>
                  {error}
                  {unverifiedEmail && (
                    <button
                      type="button"
                      onClick={handleResendVerification}
                      className={cn(RESEND_BUTTON, resendSent ? 'cursor-default' : 'cursor-pointer')}
                    >
                      {resendSent ? 'Verification email sent — check your inbox.' : 'Resend verification email'}
                    </button>
                  )}
                </div>
              )}

              <button type="submit" disabled={loading} className={cn(SUBMIT_BUTTON_BASE, 'mt-0.5 px-5', loading ? 'cursor-wait opacity-70' : 'cursor-pointer')}>
                {loading ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
                {!loading && <ArrowRight size={16} />}
              </button>
            </form>

            <p className="mt-5.5 text-center text-[13px] text-muted-foreground">
              {mode === 'signin' ? "Don't have an account?" : 'Already have an account?'}
              {' '}
              <button onClick={() => { setMode(m => m === 'signin' ? 'signup' : 'signin'); setError(''); }} className={MODE_TOGGLE_BUTTON}>
                {mode === 'signin' ? 'Sign up' : 'Sign in'}
                <ChevronRight size={13} className="ml-0.5 align-middle" />
              </button>
            </p>

            <AuthLegalLinks marginTop={16} />
          </div>
        </div>
      </div>
    );
  }

  // ---- DESKTOP LAYOUT (≥ 1024px) ----
  return (
    <div className="flex min-h-dvh w-full text-foreground">
      {/* Left Panel: Branding */}
      <div className="relative flex flex-1 flex-col justify-center overflow-hidden bg-linear-to-br from-[#1F2124] via-[#2D2F33] to-[#3A3C41] px-14 py-12">
        <div className="pointer-events-none absolute -top-20 -right-20 h-[320px] w-[320px] rounded-full bg-[radial-gradient(circle,rgba(254,128,41,0.15)_0%,transparent_70%)]" />
        <div className="pointer-events-none absolute -bottom-[60px] -left-[60px] h-[240px] w-[240px] rounded-full bg-[radial-gradient(circle,rgba(8,145,178,0.12)_0%,transparent_70%)]" />
        <div className="pointer-events-none absolute top-[40%] right-[10%] h-[180px] w-[180px] rounded-full bg-[radial-gradient(circle,rgba(124,58,237,0.08)_0%,transparent_70%)]" />

        <div className="mb-12 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-btn bg-primary">
            <Layers size={20} color="#FFFFFF" />
          </div>
          <span className="text-[22px] font-extrabold tracking-[-0.5px] text-white">FlowDeck</span>
        </div>

        <h1 className="mb-4 max-w-[440px] text-4xl font-extrabold leading-[1.15] tracking-[-0.5px] text-white">
          Manage projects with
          <span className="text-primary"> clarity and speed</span>
        </h1>
        <p className="mb-10 max-w-[400px] text-[15px] leading-[1.6] text-white/60">
          The all-in-one workspace for teams who ship. Plan timelines, track progress, and collaborate — all in one place.
        </p>

        <div className="flex flex-col gap-5">
          {FEATURES.map((f, i) => (
            <div key={i} className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-[rgba(254,128,41,0.12)]">
                <f.icon size={18} className="text-primary" />
              </div>
              <div>
                <div className="mb-0.5 text-sm font-bold text-white">{f.title}</div>
                <div className="text-[13px] leading-snug text-white/50">{f.desc}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-12 flex items-center gap-3">
          <div className="flex">
            {SOCIAL_AVATAR_BG.map((bg, i) => (
              <div key={i} className={cn('flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#2D2F33] text-[10px] font-extrabold text-white', bg, i > 0 && '-ml-2')}>
                {['AC', 'TB', 'NE', 'SA'][i]}
              </div>
            ))}
          </div>
          <span className="text-[13px] text-white/50">Trusted by 2,000+ teams worldwide</span>
        </div>
      </div>

      {/* Right Panel: Form */}
      <div className="relative flex flex-1 flex-col items-center justify-center bg-card p-12">
        {hasExistingSession && onLogout && (
          <button
            onClick={onLogout}
            className="absolute top-6 right-6 flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-transparent px-3.5 py-1.5 text-[13px] text-muted-foreground"
          >
            <LogOut size={14} /> Sign out
          </button>
        )}

        <div className="w-full max-w-[380px]">
          <div className="mb-8 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
              <Layers size={16} color="#FFFFFF" />
            </div>
            <span className="text-lg font-extrabold tracking-[-0.3px] text-foreground">FlowDeck</span>
          </div>

          <h2 className="mb-1.5 text-[26px] font-extrabold tracking-[-0.3px]">
            {mode === 'signin' ? 'Welcome back' : 'Create your account'}
          </h2>
          <p className="mb-8 text-sm text-muted-foreground">
            {mode === 'signin'
              ? 'Sign in to your workspace to continue'
              : 'Get started with FlowDeck in seconds'}
          </p>

          {IS_DEMO_ENV && (
          <button
            onClick={handleDemo}
            disabled={loading}
            className={cn(DEMO_BUTTON_BASE, 'mb-4 px-5', loading ? 'cursor-wait opacity-70' : 'cursor-pointer')}
          >
            <Sparkles size={16} />
            {loading ? 'Signing in…' : 'Try demo workspace'}
          </button>
          )}

          <div className="mb-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs uppercase tracking-[0.5px] text-ink-faint">or continue with email</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {mode === 'signup' && (
              <div>
                <label className={cn(LABEL_BLOCK, 'mb-[6px]')}>Full name</label>
                <input
                  type="text" placeholder="Wale Johnson" value={name}
                  onChange={e => setName(e.target.value)}
                  onFocus={() => setFocused('name')} onBlur={() => setFocused(null)}
                  className={cn(INPUT_BASE, focused === 'name' && INPUT_FOCUS)}
                  autoComplete="name"
                />
              </div>
            )}

            <div>
              <label className={cn(LABEL_BLOCK, 'mb-[6px]')}>Email address</label>
              <input
                type="email" placeholder="you@company.com" value={email}
                onChange={e => setEmail(e.target.value)}
                onFocus={() => setFocused('email')} onBlur={() => setFocused(null)}
                className={cn(INPUT_BASE, focused === 'email' && INPUT_FOCUS)}
                autoComplete="email"
              />
            </div>

            <div>
              <label className={cn(LABEL_ROW, 'mb-[6px]')}>
                <span className="text-[13px] font-semibold text-foreground">Password</span>
                {mode === 'signin' && (
                  <button type="button" onClick={() => router.push(routes.forgotPassword())} className={FORGOT_BUTTON}>Forgot password?</button>
                )}
              </label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'} placeholder="••••••••" value={password}
                  onChange={e => setPassword(e.target.value)}
                  onFocus={() => setFocused('password')} onBlur={() => setFocused(null)}
                  className={cn(INPUT_BASE, 'pr-11', focused === 'password' && INPUT_FOCUS)}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                />
                <button type="button" onClick={() => setShowPw(v => !v)} className={EYE_TOGGLE}>
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && (
              <div className={ERROR_BOX}>
                {error}
                {unverifiedEmail && (
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    className={cn(RESEND_BUTTON, resendSent ? 'cursor-default' : 'cursor-pointer')}
                  >
                    {resendSent ? 'Verification email sent — check your inbox.' : 'Resend verification email'}
                  </button>
                )}
              </div>
            )}

            <button type="submit" disabled={loading} className={cn(SUBMIT_BUTTON_BASE, 'mt-1 px-5', loading ? 'cursor-wait opacity-70' : 'cursor-pointer')}>
              {loading ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
              {!loading && <ArrowRight size={16} />}
            </button>
          </form>

          <p className="mt-6 text-center text-[13px] text-muted-foreground">
            {mode === 'signin' ? "Don't have an account?" : 'Already have an account?'}
            {' '}
            <button onClick={() => { setMode(m => m === 'signin' ? 'signup' : 'signin'); setError(''); }} className={MODE_TOGGLE_BUTTON}>
              {mode === 'signin' ? 'Sign up' : 'Sign in'}
              <ChevronRight size={13} className="ml-0.5 align-middle" />
            </button>
          </p>

          <AuthLegalLinks marginTop={20} />
        </div>
      </div>
    </div>
  );
}
