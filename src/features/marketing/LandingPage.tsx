import React from 'react';
import Link from 'next/link';
import { ArrowRight, CircleCheck, Cloud, FolderSync, Lock, CreditCard, MousePointerClick, Sparkles } from 'lucide-react';
import { routes } from '@/shared/navigation/routes';
import { BENTO_FEATURES, FILE_STORAGE_PROVIDERS, GETTING_STARTED_STEPS, LANDING_FAQS, PROJECT_VIEWS } from './landing-content';
import { PRIMARY_BUTTON, SECONDARY_BUTTON, GHOST_LINK } from './buttons';
import { Reveal, Stagger, StaggerItem } from './components/Reveal';
import { HeroEnter } from './components/HeroEnter';
import { SectionHeading } from './components/SectionHeading';
import { HeroShowcase } from './components/HeroShowcase';
import { FeatureVisual } from './components/FeatureVisuals';
import { StorageDiagram } from './components/StorageDiagram';
import { ViewsTabs } from './components/ViewsTabs';
import { FaqAccordion } from './components/FaqAccordion';
import { CtaBanner } from './components/CtaBanner';
import { FreelancerBand } from './components/FreelancerBand';

/**
 * Public landing page shown at `/` to visitors who are not signed in.
 *
 * The page is a Server Component for copy and SEO; the animated pieces
 * (hero showcase, view tabs, FAQ accordion, reveal-on-scroll wrappers) are
 * small client islands. Colours come from the theme tokens in globals.css;
 * public pages always render light (see AppThemeProvider). Every claim
 * maps to a feature that exists in the product today.
 */
export function LandingPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <Hero />
      <Features />
      <FreelancerBand />
      <FilesOwnership />
      <ViewsSection />
      <HowItWorks />
      <Faq />
      <CtaBanner />
    </div>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      {/* Aurora background: brand glow + dot grid, purely decorative. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 left-1/2 h-[28rem] w-[60rem] -translate-x-1/2 rounded-full bg-primary/10 blur-3xl dark:bg-[#FE8029]/10" />
        <div className="absolute right-[-8rem] top-40 h-72 w-72 rounded-full bg-teal/10 blur-3xl" />
        <div className="absolute left-[-6rem] top-72 h-64 w-64 rounded-full bg-purple/10 blur-3xl" />
        <div className="absolute inset-0 opacity-[0.35] [background-image:radial-gradient(color-mix(in_srgb,var(--foreground)_10%,transparent)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,black,transparent)]" />
      </div>

      <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 md:pt-20">
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <HeroEnter step={0}>
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-dark dark:text-[#FE8029]">
              <Sparkles size={14} aria-hidden="true" />
              Free for everyone — no credit card required
            </span>
          </HeroEnter>
          <HeroEnter step={1}>
            <h1 className="mt-5 text-balance text-4xl font-extrabold leading-[1.08] tracking-[-1.2px] sm:text-5xl lg:text-[3.6rem]">
              Less time in the tool. <span className="bg-linear-to-r from-primary to-accent-bright bg-clip-text text-transparent">More time leading the work.</span>
            </h1>
          </HeroEnter>
          <HeroEnter step={2}>
            <p className="mt-5 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
              Name your project and pick a finish date, and your plan is laid out with dates. Add a task in one line:
              who, when and how urgent are a tap each. Boards, timelines, budgets and approvals are there when you
              need them, and your files stay in your own cloud.
            </p>
          </HeroEnter>
          <HeroEnter step={3}>
            <div className="mt-8 mb-6 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
              <Link href={routes.signup()} className={`${PRIMARY_BUTTON} w-full sm:w-auto`}>
                Get started free
                <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
              <Link href={routes.features()} className={`${SECONDARY_BUTTON} w-full sm:w-auto`}>
                See what's inside
              </Link>
            </div>
          </HeroEnter>
          <HeroEnter step={4}>
            <p className="mb-4 text-sm text-muted-foreground">
              Freelancer?{' '}
              <Link href={routes.signupAsFreelancer()} className="font-semibold text-primary underline-offset-4 hover:underline">
                Join and get hired
              </Link>
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CreditCard size={14} className="text-green" aria-hidden="true" />
                No credit card, ever
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FolderSync size={14} className="text-green" aria-hidden="true" />
                Files stay in your cloud
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock size={14} className="text-green" aria-hidden="true" />
                Nothing to cancel
              </span>
            </div>
          </HeroEnter>
          <HeroEnter step={5}>
            <ul className="mt-6 flex flex-wrap items-center justify-center gap-2" aria-label="Project views">
              {PROJECT_VIEWS.map(({ icon: Icon, label }) => (
                <li key={label} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm">
                  <Icon size={14} aria-hidden="true" />
                  {label}
                </li>
              ))}
            </ul>
          </HeroEnter>
        </div>

        <div className="mt-14">
          <HeroShowcase />
        </div>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section aria-labelledby="features-heading" className="border-t border-border bg-card">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24">
        <SectionHeading
          eyebrow="Everything included"
          title="Everything a project needs, in one place"
          description="From the first task to the final sign-off: the plan, the people, the money and the paperwork — without stitching six tools together."
        />
        <Stagger className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" gap={0.07}>
          {BENTO_FEATURES.map((feature) => (
            <StaggerItem key={feature.title} className={feature.wide ? 'sm:col-span-2' : ''}>
              <div className="group flex h-full flex-col rounded-2xl border border-border bg-background p-5 transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_16px_40px_-16px_rgba(194,65,12,0.28)]">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary transition-transform duration-300 group-hover:scale-110">
                    <feature.icon size={19} aria-hidden="true" />
                  </span>
                  <h3 className="text-base font-bold">{feature.title}</h3>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{feature.description}</p>
                <div aria-hidden="true" className="mt-auto">
                  <FeatureVisual visual={feature.visual} />
                </div>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

function FilesOwnership() {
  return (
    <section aria-labelledby="files-heading" className="border-t border-border">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[0.9fr_1.1fr]">
        <Reveal>
          <span className="inline-flex items-center gap-2 rounded-full border border-teal/30 bg-teal-soft px-3 py-1 text-xs font-semibold text-teal-deep dark:text-teal">
            <Cloud size={14} aria-hidden="true" />
            Your files stay yours
          </span>
          <h2 id="files-heading" className="mt-4 text-balance text-3xl font-extrabold tracking-[-0.8px] sm:text-4xl">
            We store your work, not your files
          </h2>
          <p className="mt-4 text-pretty text-base leading-relaxed text-muted-foreground">
            Connect your own Google Drive and files live exactly where they already do. Swifter
            Manager keeps lightweight metadata — names, links, task associations — so files appear right beside the
            work without ever being uploaded to us.
          </p>
          <ul className="mt-6 flex flex-col gap-3">
            {[
              'No file bytes on our servers — references, not copies',
              'Connection tokens encrypted before they are stored',
              'Disconnect anytime; your files do not move an inch',
            ].map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-sm font-medium">
                <CircleCheck size={17} className="mt-0.5 shrink-0 text-green" aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-col items-start gap-2 text-sm">
            <div className="flex flex-wrap items-center gap-2" aria-label="Supported cloud storage providers">
              {FILE_STORAGE_PROVIDERS.map((provider) => (
                <span key={provider.name} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                  <provider.icon size={13} className="text-teal" aria-hidden="true" />
                  {provider.name}
                  {!provider.available && <span className="font-medium text-ink-faint">· coming soon</span>}
                </span>
              ))}
            </div>
            <Link href={routes.security()} className={`${GHOST_LINK} mt-1`}>
              Read the data-ownership details
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </Reveal>
        <Reveal delay={0.15}>
          <StorageDiagram />
        </Reveal>
      </div>
    </section>
  );
}

function ViewsSection() {
  return (
    <section aria-labelledby="views-heading" className="border-t border-border bg-card">
      <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 md:py-24">
        <SectionHeading
          eyebrow="Same project, four ways"
          title="Work the way your brain works"
          description="Every project opens as a board, timeline, sheet or calendar — switch anytime, and everyone stays on the same source of truth."
        />
        <Reveal className="mt-10">
          <ViewsTabs />
        </Reveal>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section aria-labelledby="how-heading" className="border-t border-border">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24">
        <SectionHeading eyebrow="How it works" title="Working in under a minute" description="Two short setup steps, then you are looking at a real plan instead of an empty screen." />
        <div className="relative mt-12 grid gap-8 md:grid-cols-3">
          {/* Connector line behind the step numbers (decorative). */}
          <div aria-hidden="true" className="absolute left-8 right-8 top-7 hidden h-px bg-border md:block" />
          {GETTING_STARTED_STEPS.map((step, index) => (
            <Reveal key={step.title} delay={index * 0.12}>
              <div className="relative flex flex-col items-start gap-3">
                <span className="relative z-10 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-lg font-extrabold text-primary-foreground shadow-[0_8px_20px_-6px_rgba(194,65,12,0.5)]">
                  {index + 1}
                </span>
                <h3 className="mt-1 text-base font-bold">{step.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{step.description}</p>
              </div>
            </Reveal>
          ))}
        </div>
        <Reveal className="mt-10 flex justify-center">
          <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm text-muted-foreground">
            <MousePointerClick size={15} className="text-primary" aria-hidden="true" />
            Works in the browser on phones, tablets and computers.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-20 border-t border-border bg-card">
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 md:py-24">
        <SectionHeading eyebrow="FAQ" title="Straight answers" description="The questions people ask before they sign up — answered the way we would answer a friend." />
        <Reveal className="mt-10">
          <FaqAccordion faqs={LANDING_FAQS} />
        </Reveal>
      </div>
    </section>
  );
}
