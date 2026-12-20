import React from 'react';
import Link from 'next/link';
import { ArrowRight, CircleCheck } from 'lucide-react';
import { BrandMark } from '@/components/brand/BrandMark';
import { routes } from '@/shared/navigation/routes';
import { GETTING_STARTED_STEPS, LANDING_FEATURES, PROJECT_VIEWS } from './landing-content';

/**
 * Public landing page shown at `/` to visitors who are not signed in.
 *
 * A Server Component with no client JavaScript: it is static marketing
 * content, so it renders fast on any device and is fully indexable. Colours
 * come from the theme tokens in globals.css, so light and dark mode both work.
 */

const SIGN_UP_HREF = routes.signup();
const SIGN_IN_HREF = routes.login();

const PRIMARY_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground no-underline shadow-sm transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
const SECONDARY_BUTTON =
  'inline-flex items-center justify-center rounded-xl border border-border bg-card px-5 py-3 text-sm font-semibold text-foreground no-underline transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

export function LandingPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <SiteHeader />
      <main>
        <Hero />
        <Features />
        <GettingStarted />
        <ClosingCallToAction />
      </main>
      <SiteFooter />
    </div>
  );
}

function SiteHeader() {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 text-foreground no-underline">
          <BrandMark size="sm" />
          <span className="text-base font-bold tracking-[-0.3px] sm:text-lg">Swifter Manager</span>
        </Link>
        <nav aria-label="Account" className="flex items-center gap-2">
          <Link href={SIGN_IN_HREF} className="rounded-lg px-3 py-2 text-sm font-medium text-foreground no-underline hover:bg-muted">
            Sign in
          </Link>
          <Link href={SIGN_UP_HREF} className="hidden rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground no-underline hover:opacity-90 sm:inline-flex">
            Get started
          </Link>
        </nav>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-12 pb-16 sm:px-6 md:pt-20 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
      <div>
        <h1 className="text-[34px] leading-[1.1] font-extrabold tracking-[-1px] sm:text-5xl">
          Plan, track and deliver your projects in one place.
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          Swifter Manager brings tasks, timelines, budgets, approvals and your team together, so everyone knows
          what to do next and when it is due.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link href={SIGN_UP_HREF} className={PRIMARY_BUTTON}>
            Get started
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link href={SIGN_IN_HREF} className={SECONDARY_BUTTON}>
            Sign in
          </Link>
        </div>
        <ul className="mt-8 flex flex-wrap gap-2" aria-label="Project views">
          {PROJECT_VIEWS.map(({ icon: Icon, label }) => (
            <li
              key={label}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground"
            >
              <Icon size={14} aria-hidden="true" />
              {label}
            </li>
          ))}
        </ul>
      </div>
      <BoardPreview />
    </section>
  );
}

/** Example columns for the decorative board illustration in the hero. */
const PREVIEW_COLUMNS = [
  { title: 'To do', dot: 'bg-status-backlog-fg', cards: ['Draft launch plan', 'Collect vendor quotes'] },
  { title: 'In progress', dot: 'bg-status-progress-fg', cards: ['Design homepage', 'Set up budget'] },
  { title: 'Done', dot: 'bg-status-done-fg', cards: ['Kick-off meeting'] },
] as const;

/**
 * A small drawn board, built from the app's own tokens rather than a
 * screenshot, so it stays sharp and follows light and dark mode. Purely
 * decorative: hidden from screen readers.
 */
function BoardPreview() {
  return (
    <div aria-hidden="true" className="rounded-2xl border border-border bg-card p-3 shadow-lg sm:p-4">
      <div className="mb-3 flex items-center gap-2 px-1">
        <span className="h-2.5 w-2.5 rounded-full bg-accent-bright" />
        <span className="text-sm font-semibold">Website launch</span>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {PREVIEW_COLUMNS.map((column) => (
          <div key={column.title} className="min-w-0 rounded-xl bg-muted p-2 sm:p-2.5">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground sm:text-xs">
              <span className={`h-2 w-2 shrink-0 rounded-full ${column.dot}`} />
              <span className="truncate">{column.title}</span>
            </div>
            <div className="flex flex-col gap-2">
              {column.cards.map((card) => (
                <div key={card} className="rounded-lg border border-border bg-card p-2 text-[11px] leading-snug sm:text-xs">
                  {card}
                  <div className="mt-2 h-1.5 w-3/5 rounded-full bg-muted" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Features() {
  return (
    <section aria-labelledby="features-heading" className="border-t border-border bg-card">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20">
        <h2 id="features-heading" className="text-2xl font-bold tracking-[-0.5px] sm:text-3xl">
          Everything a project needs
        </h2>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          From the first task to the final sign-off, keep the plan, the people and the paperwork together.
        </p>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {LANDING_FEATURES.map(({ icon: Icon, title, description }) => (
            <li key={title} className="rounded-2xl border border-border bg-background p-5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-primary">
                <Icon size={18} aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function GettingStarted() {
  return (
    <section aria-labelledby="getting-started-heading" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20">
      <h2 id="getting-started-heading" className="text-2xl font-bold tracking-[-0.5px] sm:text-3xl">
        Up and running in minutes
      </h2>
      <ol className="mt-10 grid gap-6 md:grid-cols-3">
        {GETTING_STARTED_STEPS.map((step, index) => (
          <li key={step.title} className="flex gap-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
              {index + 1}
            </span>
            <div>
              <h3 className="text-base font-semibold">{step.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{step.description}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-10 flex items-center gap-2 text-sm text-muted-foreground">
        <CircleCheck size={16} className="text-primary" aria-hidden="true" />
        Works in the browser on phones, tablets and computers.
      </p>
    </section>
  );
}

function ClosingCallToAction() {
  return (
    <section className="px-4 pb-16 sm:px-6 md:pb-20">
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 rounded-3xl bg-linear-to-br from-[#1F2124] to-[#2D2F33] px-6 py-10 sm:px-10 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white sm:text-3xl">Ready to get your projects moving?</h2>
          <p className="mt-2 text-white/70">Create your workspace and start your first project today.</p>
        </div>
        <Link href={SIGN_UP_HREF} className={`${PRIMARY_BUTTON} w-full md:w-auto`}>
          Get started
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2">
          <BrandMark size="sm" />
          <span>© {new Date().getFullYear()} Swifter Manager</span>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-5">
          <Link href={routes.terms()} className="text-muted-foreground no-underline hover:text-foreground">
            Terms of Service
          </Link>
          <Link href={routes.privacy()} className="text-muted-foreground no-underline hover:text-foreground">
            Privacy Policy
          </Link>
          <Link href={SIGN_IN_HREF} className="text-muted-foreground no-underline hover:text-foreground">
            Sign in
          </Link>
        </nav>
      </div>
    </footer>
  );
}
