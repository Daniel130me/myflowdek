import React from 'react';
import Link from 'next/link';
import { ArrowRight, FolderSync, ShieldCheck } from 'lucide-react';
import { routes } from '@/shared/navigation/routes';
import { FILE_FLOW_STEPS, SECURITY_POINTS } from './landing-content';
import { PRIMARY_BUTTON, SECONDARY_BUTTON, GHOST_LINK } from './buttons';
import { Reveal, Stagger, StaggerItem } from './components/Reveal';
import { HeroEnter } from './components/HeroEnter';
import { SectionHeading } from './components/SectionHeading';
import { StorageDiagram } from './components/StorageDiagram';
import { CtaBanner } from './components/CtaBanner';

/**
 * The security & data-ownership page. Claims here map to implemented
 * behaviour: files stay in the user's connected cloud storage, provider
 * tokens are encrypted at rest, permissions come from explicit roles, and
 * sensitive actions land in an audit log.
 */
export function SecurityPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <SecurityHero />
      <FileFlow />
      <SecurityGrid />
      <MetadataExplainer />
      <CtaBanner
        title="A workspace you can hand your work to"
        description="Files stay in your cloud, credentials are encrypted, roles are explicit and actions are logged. Create your workspace and see for yourself."
      />
    </div>
  );
}

function SecurityHero() {
  return (
    <section className="relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -top-36 left-1/2 h-96 w-[54rem] -translate-x-1/2 rounded-full bg-primary/10 blur-3xl dark:bg-[#FE8029]/10" />
        <div className="absolute inset-0 opacity-[0.35] [background-image:radial-gradient(color-mix(in_srgb,var(--foreground)_10%,transparent)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_55%_45%_at_50%_0%,black,transparent)]" />
      </div>
      <div className="relative mx-auto flex max-w-6xl flex-col items-center px-4 pb-16 pt-14 text-center sm:px-6 md:pt-20">
        <HeroEnter step={0}>
          <span className="inline-flex items-center gap-2 rounded-full border border-teal/30 bg-teal-soft px-3.5 py-1.5 text-xs font-semibold text-teal-deep dark:text-teal">
            <ShieldCheck size={14} aria-hidden="true" />
            Security &amp; data ownership
          </span>
        </HeroEnter>
        <HeroEnter step={1}>
          <h1 className="mt-5 max-w-3xl text-balance text-4xl font-extrabold leading-[1.08] tracking-[-1.2px] sm:text-5xl">
            Your work <span className="bg-linear-to-r from-primary to-accent-bright bg-clip-text text-transparent">belongs to you</span>
          </h1>
        </HeroEnter>
        <HeroEnter step={2}>
          <p className="mt-5 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
            Most tools ask you to upload your files to their storage and trust their word for the rest. Swifter
            Manager was built the other way around: your files never leave your cloud, and what does live in the
            workspace is protected by explicit roles, encryption and an audit log.
          </p>
        </HeroEnter>
        <HeroEnter step={3}>
          <div className="mt-8 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
            <Link href={routes.signup()} className={`${PRIMARY_BUTTON} w-full sm:w-auto`}>
              Create your workspace
              <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
            <Link href={routes.privacy()} className={`${SECONDARY_BUTTON} w-full sm:w-auto`}>
              Read the privacy policy
            </Link>
          </div>
        </HeroEnter>
      </div>
    </section>
  );
}

function FileFlow() {
  return (
    <section aria-labelledby="file-flow-heading" className="border-t border-border bg-card">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24">
        <SectionHeading
          eyebrow="How it works"
          title="The journey of a file — none of it through us"
          description="From connecting your cloud to disconnecting from it, the file bytes stay on your side of the line."
        />
        <Stagger className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" gap={0.08}>
          {FILE_FLOW_STEPS.map((step, index) => (
            <StaggerItem key={step.title}>
              <div className="relative h-full rounded-2xl border border-border bg-background p-5">
                <span className="absolute -top-3 left-5 flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                  {index + 1}
                </span>
                <h3 className="mt-2 text-sm font-bold">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.description}</p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

function SecurityGrid() {
  return (
    <section aria-labelledby="security-grid-heading" className="border-t border-border">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24">
        <SectionHeading
          eyebrow="The details"
          title="Protections you do not have to think about"
          description="Quiet, boring, correct — the way infrastructure should feel from where you sit."
        />
        <Stagger className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" gap={0.07}>
          {SECURITY_POINTS.map((point) => (
            <StaggerItem key={point.title}>
              <div className="h-full rounded-2xl border border-border bg-card p-5 transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_16px_40px_-16px_rgba(194,65,12,0.28)]">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-primary">
                  <point.icon size={19} aria-hidden="true" />
                </span>
                <h3 className="mt-3.5 text-base font-bold">{point.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{point.description}</p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

function MetadataExplainer() {
  return (
    <section aria-labelledby="metadata-heading" className="border-t border-border bg-card">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24">
        <SectionHeading
          eyebrow="What we keep"
          title="Metadata, so the app can be useful"
          description="This is the entire footprint of your files inside Swifter Manager — a fraction of what the file system already knows about them."
        />
        <Reveal className="mt-12">
          <StorageDiagram />
        </Reveal>
        <Reveal className="mt-8 flex justify-center">
          <p className="inline-flex max-w-xl items-start justify-center gap-2 text-center text-sm text-muted-foreground">
            <FolderSync size={16} className="mt-0.5 shrink-0 text-teal" aria-hidden="true" />
            Disconnect a provider and the references disappear from the app while your files remain untouched in your
            own cloud.
          </p>
        </Reveal>
        <Reveal className="mt-6 flex justify-center">
          <Link href={routes.terms()} className={GHOST_LINK}>
            Read the Terms of Service
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}
