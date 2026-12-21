import React from 'react';
import Link from 'next/link';
import { ArrowRight, CircleCheck, FolderSync, ScrollText, Sparkles, Users } from 'lucide-react';
import { routes } from '@/shared/navigation/routes';
import { BENTO_FEATURES } from './landing-content';
import { PRIMARY_BUTTON, SECONDARY_BUTTON, GHOST_LINK } from './buttons';
import { Reveal, Stagger, StaggerItem } from './components/Reveal';
import { HeroEnter } from './components/HeroEnter';
import { SectionHeading } from './components/SectionHeading';
import { FeatureVisual } from './components/FeatureVisuals';
import { ViewsTabs } from './components/ViewsTabs';
import { StorageDiagram } from './components/StorageDiagram';
import { CtaBanner } from './components/CtaBanner';
import { FreelancerBand } from './components/FreelancerBand';

/**
 * The features page: a guided product tour for visitors who want more depth
 * than the landing page — the full bento grid, the interactive view
 * showcase, an AI spotlight and the data-ownership explainer.
 */
export function FeaturesPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <FeaturesHero />
      <AllFeatures />
      <ViewsShowcase />
      <AiSpotlight />
      <OwnershipExplainer />
      <TrustStrip />
      <FreelancerBand />
      <CtaBanner title="See it on your own projects" description="The fastest way to evaluate a workspace is to put your real work in it. Set up is minutes, it is free, and your files never leave your cloud." />
    </div>
  );
}

function FeaturesHero() {
  return (
    <section className="relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -top-36 left-1/2 h-96 w-[54rem] -translate-x-1/2 rounded-full bg-primary/10 blur-3xl dark:bg-[#FE8029]/10" />
        <div className="absolute inset-0 opacity-[0.35] [background-image:radial-gradient(color-mix(in_srgb,var(--foreground)_10%,transparent)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_55%_45%_at_50%_0%,black,transparent)]" />
      </div>
      <div className="relative mx-auto flex max-w-6xl flex-col items-center px-4 pb-16 pt-14 text-center sm:px-6 md:pt-20">
        <HeroEnter step={0}>
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-dark dark:text-[#FE8029]">
            <Sparkles size={14} aria-hidden="true" />
            Product tour
          </span>
        </HeroEnter>
        <HeroEnter step={1}>
          <h1 className="mt-5 max-w-3xl text-balance text-4xl font-extrabold leading-[1.08] tracking-[-1.2px] sm:text-5xl">
            Everything a project needs. <span className="bg-linear-to-r from-primary to-accent-bright bg-clip-text text-transparent">Nothing held back.</span>
          </h1>
        </HeroEnter>
        <HeroEnter step={2}>
          <p className="mt-5 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
            Timelines, boards, budgets, approvals, automations, documents, an AI assistant and a talent network —
            built into one workspace instead of sold back to you as add-ons.
          </p>
        </HeroEnter>
        <HeroEnter step={3}>
          <div className="mt-8 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
            <Link href={routes.signup()} className={`${PRIMARY_BUTTON} w-full sm:w-auto`}>
              Try it free
              <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
            <Link href={routes.pricing()} className={`${SECONDARY_BUTTON} w-full sm:w-auto`}>
              See pricing (it's free)
            </Link>
          </div>
        </HeroEnter>
      </div>
    </section>
  );
}

function AllFeatures() {
  return (
    <section aria-labelledby="all-features-heading" className="border-t border-border bg-card">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24">
        <SectionHeading
          eyebrow="The full toolkit"
          title="One workspace, every job"
          description="Every card below is live in the product today — not a roadmap promise."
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

function ViewsShowcase() {
  return (
    <section aria-labelledby="tour-views-heading" className="border-t border-border">
      <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 md:py-24">
        <SectionHeading
          eyebrow="Four views, one truth"
          title="Switch perspectives without switching tools"
          description="Planners live in the timeline, doers in the board, detail people in the sheet, and everyone checks the calendar. Same project, same data."
        />
        <Reveal className="mt-10">
          <ViewsTabs />
        </Reveal>
      </div>
    </section>
  );
}

function AiSpotlight() {
  return (
    <section aria-labelledby="ai-heading" className="border-t border-border bg-card">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-2">
        <Reveal>
          <span className="inline-flex items-center gap-2 rounded-full border border-purple/30 bg-purple-soft px-3 py-1 text-xs font-semibold text-purple dark:text-purple">
            <Sparkles size={14} aria-hidden="true" />
            AI assistant
          </span>
          <h2 id="ai-heading" className="mt-4 text-balance text-3xl font-extrabold tracking-[-0.8px] sm:text-4xl">
            Ask your project a question
          </h2>
          <p className="mt-4 text-pretty text-base leading-relaxed text-muted-foreground">
            Instead of digging through tasks and comments, ask. The assistant reads the project you have open and
            answers with where things actually stand — what is done, what is slipping and what needs a decision.
          </p>
          <ul className="mt-6 flex flex-col gap-3">
            {[
              'Summaries grounded in your project, not guesses',
              'One click from any project workspace',
              'Included free — not a paid add-on',
            ].map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-sm font-medium">
                <CircleCheck size={17} className="mt-0.5 shrink-0 text-green" aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal delay={0.15}>
          <div aria-hidden="true" className="rounded-2xl border border-border bg-background p-5 sm:p-6">
            <div className="flex flex-col gap-3">
              <div className="ml-auto max-w-[80%] rounded-2xl rounded-br-md border border-border bg-muted px-4 py-3 text-sm">
                What should we focus on this week?
              </div>
              <div className="mr-auto flex max-w-[85%] items-start gap-2 rounded-2xl rounded-bl-md border border-primary/40 bg-accent px-4 py-3 text-sm text-accent-dark dark:text-[#F9DCC7]">
                <Sparkles size={16} className="mt-0.5 shrink-0 text-primary" />
                <span>
                  Two tasks on the critical path are due in 3 days and one is unassigned. Budget spend is at 68% with
                  40% of the work left — worth a look before Friday.
                </span>
              </div>
              <div className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
                grounded in this project
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function OwnershipExplainer() {
  return (
    <section aria-labelledby="ownership-heading" className="border-t border-border">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24">
        <SectionHeading
          eyebrow="Data ownership"
          title="Files stay in your cloud. By design."
          description="The app references your files where they already live — it never needs a copy of them."
        />
        <Reveal className="mt-12">
          <StorageDiagram />
        </Reveal>
        <Reveal className="mt-8 flex justify-center">
          <Link href={routes.security()} className={GHOST_LINK}>
            See how credentials, roles and the audit log protect your workspace
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

function TrustStrip() {
  const tiles = [
    { icon: Users, title: 'Roles, not vibes', text: 'Owner, admin, contributor and guest — permissions come from explicit roles you assign.' },
    { icon: ScrollText, title: 'Audit log', text: 'Sensitive actions are recorded, so there is always an answer to “who did what, when?”.', },
    { icon: FolderSync, title: 'Encrypted connections', text: 'Storage provider tokens are encrypted before they are stored and decrypted only in memory.' },
  ];
  return (
    <section aria-labelledby="trust-heading" className="border-t border-border bg-card">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20">
        <SectionHeading eyebrow="Trust" title="The serious parts, done quietly" />
        <Stagger className="mt-10 grid gap-4 md:grid-cols-3" gap={0.08}>
          {tiles.map((tile) => (
            <StaggerItem key={tile.title}>
              <div className="h-full rounded-2xl border border-border bg-background p-5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-primary">
                  <tile.icon size={18} aria-hidden="true" />
                </span>
                <h3 className="mt-3.5 text-sm font-bold">{tile.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{tile.text}</p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}
