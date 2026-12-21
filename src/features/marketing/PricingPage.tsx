import React from 'react';
import Link from 'next/link';
import { ArrowRight, CircleCheck, CreditCard, FolderSync, Lock, TimerReset, X } from 'lucide-react';
import { routes } from '@/shared/navigation/routes';
import { FREE_PLAN_INCLUDES, PRICING_FAQS } from './landing-content';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from './buttons';
import { Reveal, Stagger, StaggerItem } from './components/Reveal';
import { HeroEnter } from './components/HeroEnter';
import { SectionHeading } from './components/SectionHeading';
import { FaqAccordion } from './components/FaqAccordion';
import { CtaBanner } from './components/CtaBanner';

/**
 * The pricing page. One plan, zero cost: pricing is free for everyone
 * during launch (owner decision), so instead of fake tiers the page sells
 * the honesty — everything included, no card, files stay in your cloud —
 * and contrasts it with how "usual" SaaS free plans work.
 */
export function PricingPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <PricingHero />
      <IncludedGrid />
      <FinePrint />
      <Comparison />
      <PricingFaq />
      <CtaBanner title="Ready when you are" description="Create your workspace now — free, no card, and your files stay in your own cloud. If paid plans ever arrive, you will hear it from us well in advance." />
    </div>
  );
}

function PricingHero() {
  return (
    <section className="relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -top-36 left-1/2 h-96 w-[54rem] -translate-x-1/2 rounded-full bg-primary/10 blur-3xl dark:bg-[#FE8029]/10" />
        <div className="absolute inset-0 opacity-[0.35] [background-image:radial-gradient(color-mix(in_srgb,var(--foreground)_10%,transparent)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_55%_45%_at_50%_0%,black,transparent)]" />
      </div>

      <div className="relative mx-auto flex max-w-6xl flex-col items-center px-4 pb-16 pt-14 text-center sm:px-6 md:pt-20">
        <HeroEnter step={0}>
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-dark dark:text-[#FE8029]">
            <CreditCard size={14} aria-hidden="true" />
            Simple pricing
          </span>
        </HeroEnter>
        <HeroEnter step={1}>
          <h1 className="mt-5 text-balance text-4xl font-extrabold leading-[1.08] tracking-[-1.2px] sm:text-5xl">
            Free for everyone. <span className="bg-linear-to-r from-primary to-accent-bright bg-clip-text text-transparent">Seriously.</span>
          </h1>
        </HeroEnter>
        <HeroEnter step={2}>
          <p className="mt-5 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
            Every feature, every view, every tool — nothing held behind a tier. While we are in launch mode, Swifter
            Manager costs nothing. No credit card to connect, no trial clock counting down, nothing to cancel.
          </p>
        </HeroEnter>
        <HeroEnter step={3} className="mt-10 w-full max-w-2xl">
          <div className="relative rounded-3xl border border-primary/30 bg-card p-8 shadow-[0_24px_80px_-24px_rgba(194,65,12,0.35)] sm:p-10">
            <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-primary px-4 py-1.5 text-xs font-bold text-primary-foreground shadow-sm">
              Everything included
            </span>
            <div className="flex items-end justify-center gap-2">
              <span className="text-6xl font-extrabold tracking-[-2px] sm:text-7xl">$0</span>
              <span className="pb-2 text-sm font-medium text-muted-foreground">/ forever, during launch</span>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">The whole product. For you, for your whole team, for real.</p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href={routes.signup()} className={`${PRIMARY_BUTTON} w-full sm:w-auto`}>
                Create your free workspace
                <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
              <Link href={routes.features()} className={`${SECONDARY_BUTTON} w-full sm:w-auto`}>
                Explore the features
              </Link>
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-border pt-5 text-xs font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CreditCard size={14} className="text-green" aria-hidden="true" /> No credit card
              </span>
              <span className="inline-flex items-center gap-1.5">
                <TimerReset size={14} className="text-green" aria-hidden="true" /> No expiring trial
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock size={14} className="text-green" aria-hidden="true" /> No billing details stored
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FolderSync size={14} className="text-green" aria-hidden="true" /> Files stay in your cloud
              </span>
            </div>
          </div>
        </HeroEnter>
      </div>
    </section>
  );
}

function IncludedGrid() {
  return (
    <section aria-labelledby="included-heading" className="border-t border-border bg-card">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24">
        <SectionHeading
          eyebrow="What's included"
          title="One plan. The whole product."
          description="No feature gates to work around, no seat maths. Here is what the free plan puts in your hands."
        />
        <Stagger className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" gap={0.07}>
          {FREE_PLAN_INCLUDES.map((group) => (
            <StaggerItem key={group.title}>
              <div className="h-full rounded-2xl border border-border bg-background p-5 transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_16px_40px_-16px_rgba(194,65,12,0.28)]">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-primary">
                    <group.icon size={17} aria-hidden="true" />
                  </span>
                  <h3 className="text-base font-bold">{group.title}</h3>
                </div>
                <ul className="mt-4 flex flex-col gap-2.5">
                  {group.items.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <CircleCheck size={15} className="mt-0.5 shrink-0 text-green" aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

function FinePrint() {
  const items = [
    { icon: CreditCard, title: 'No payment connection', text: 'There is no billing page and no card field. Sign-up asks for an email and a password.' },
    { icon: TimerReset, title: 'No trial that expires', text: 'Trials end; this does not. Nothing flips to paid on a Friday afternoon.' },
    { icon: Lock, title: 'No billing details stored', text: 'We never take card details, so there is nothing to leak and nothing to cancel.' },
    { icon: FolderSync, title: 'Files stay yours', text: 'Your files live in your own Google Drive — we keep metadata only.' },
  ];
  return (
    <section aria-labelledby="fineprint-heading" className="border-t border-border">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20">
        <SectionHeading eyebrow="The honest fine print" title="Free means free" description="The four sentences most pricing pages avoid — ours is the whole policy." />
        <Stagger className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" gap={0.08}>
          {items.map((item) => (
            <StaggerItem key={item.title}>
              <div className="h-full rounded-2xl border border-border bg-card p-5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-soft text-green">
                  <item.icon size={18} aria-hidden="true" />
                </span>
                <h3 className="mt-3.5 text-sm font-bold">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{item.text}</p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

function Comparison() {
  const rows: ReadonlyArray<{ label: string; us: string; them: string }> = [
    { label: 'Price today', us: 'Free for everyone', them: 'Free tier with paywalls' },
    { label: 'Credit card at sign-up', us: 'Never', them: 'Often required' },
    { label: 'Trial that expires', us: 'None', them: 'Common' },
    { label: 'Features held behind tiers', us: 'None — the whole product', them: 'Approvals, automations and AI usually cost extra' },
    { label: 'Where your files live', us: 'Your own Google Drive', them: 'Uploaded to the vendor\u2019s storage' },
    { label: 'AI assistant', us: 'Included', them: 'Frequently a paid add-on' },
  ];
  return (
    <section aria-labelledby="comparison-heading" className="border-t border-border bg-card">
      <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 md:py-24">
        <SectionHeading eyebrow="The difference" title="How “free” usually works — and how ours does" description="A quick, honest contrast with the free plans you have met before." />
        <Reveal className="mt-12 overflow-hidden rounded-2xl border border-border">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="bg-muted">
                <th scope="col" className="px-4 py-3.5 font-semibold text-muted-foreground sm:px-5">What matters</th>
                <th scope="col" className="px-4 py-3.5 font-bold sm:px-5">Swifter Manager</th>
                <th scope="col" className="px-4 py-3.5 font-semibold text-muted-foreground sm:px-5">Typical tools</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-t border-border bg-card">
                  <th scope="row" className="px-4 py-3.5 font-medium text-foreground sm:px-5">{row.label}</th>
                  <td className="px-4 py-3.5 sm:px-5">
                    <span className="inline-flex items-start gap-1.5 font-semibold text-foreground">
                      <CircleCheck size={15} className="mt-0.5 shrink-0 text-green" aria-hidden="true" />
                      {row.us}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-muted-foreground sm:px-5">
                    <span className="inline-flex items-start gap-1.5">
                      <X size={15} className="mt-0.5 shrink-0 text-red/70" aria-hidden="true" />
                      {row.them}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Reveal>
      </div>
    </section>
  );
}

function PricingFaq() {
  return (
    <section aria-labelledby="pricing-faq-heading" className="border-t border-border">
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 md:py-24">
        <SectionHeading eyebrow="Pricing FAQ" title="Ask the awkward ones" description="If “free” makes you suspicious, these are the answers you are looking for." />
        <Reveal className="mt-10">
          <FaqAccordion faqs={PRICING_FAQS} />
        </Reveal>
      </div>
    </section>
  );
}
