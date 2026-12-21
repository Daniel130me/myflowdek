import React from 'react';
import Link from 'next/link';
import { ArrowRight, BadgeCheck, CircleCheck, ShieldCheck } from 'lucide-react';
import { routes } from '@/shared/navigation/routes';
import { FREELANCER_BENEFITS, FREELANCER_FAQS, FREELANCER_STEPS } from './landing-content';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from './buttons';
import { Reveal } from './components/Reveal';
import { HeroEnter } from './components/HeroEnter';
import { SectionHeading } from './components/SectionHeading';
import { FaqAccordion } from './components/FaqAccordion';
import { CtaBanner } from './components/CtaBanner';

/**
 * `/freelancers`: the public page for people who want to earn on Swifter
 * Manager. Explains the four steps, what they get and the common
 * questions, and sends them to the freelancer sign-up.
 */
export function FreelancersPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <Hero />
      <Steps />
      <Benefits />
      <Faq />
      <CtaBanner
        title="Start earning on Swifter Manager"
        description="Make your profile today. It's free, it takes a few minutes and you don't need a workspace."
        primaryHref={routes.signupAsFreelancer()}
        primaryLabel="Join as a freelancer"
      />
    </div>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -top-36 left-1/2 h-96 w-[54rem] -translate-x-1/2 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute inset-0 opacity-[0.35] [background-image:radial-gradient(color-mix(in_srgb,var(--foreground)_10%,transparent)_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_55%_45%_at_50%_0%,black,transparent)]" />
      </div>
      <div className="relative mx-auto flex max-w-4xl flex-col items-center px-4 pb-16 pt-14 text-center sm:px-6 md:pt-20">
        <HeroEnter step={0}>
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-dark">
            <BadgeCheck size={14} aria-hidden="true" />
            For freelancers
          </span>
        </HeroEnter>
        <HeroEnter step={1}>
          <h1 className="mt-5 text-balance text-4xl font-extrabold leading-[1.08] tracking-[-1.2px] sm:text-5xl">
            Make money doing what you're <span className="bg-linear-to-r from-primary to-accent-bright bg-clip-text text-transparent">good at</span>
          </h1>
        </HeroEnter>
        <HeroEnter step={2}>
          <p className="mt-5 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
            Teams already plan their work on Swifter Manager. Make a profile, get invited to their tasks, agree a
            clear contract and get paid in naira straight to your bank.
          </p>
        </HeroEnter>
        <HeroEnter step={3}>
          <div className="mt-8 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
            <Link href={routes.signupAsFreelancer()} className={`${PRIMARY_BUTTON} w-full sm:w-auto`}>
              Join as a freelancer
              <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
            <Link href={routes.login()} className={`${SECONDARY_BUTTON} w-full sm:w-auto`}>
              I already have an account
            </Link>
          </div>
        </HeroEnter>
        <HeroEnter step={4}>
          <p className="mt-6 inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <ShieldCheck size={14} className="text-green" aria-hidden="true" />
            Free to join · Your profile stays private until you publish it
          </p>
        </HeroEnter>
      </div>
    </section>
  );
}

function Steps() {
  return (
    <section aria-labelledby="freelancer-steps-heading" className="border-t border-border bg-card">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24">
        <SectionHeading eyebrow="How it works" title="From profile to payout in four steps" />
        <ol className="m-0 mt-12 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-4">
          {FREELANCER_STEPS.map((step, index) => (
            <Reveal key={step.title} delay={index * 0.1}>
              <li className="flex h-full flex-col gap-3 rounded-2xl border border-border bg-background p-5">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-base font-extrabold text-primary-foreground">
                  {index + 1}
                </span>
                <h3 className="m-0 text-base font-bold">{step.title}</h3>
                <p className="m-0 text-sm leading-relaxed text-muted-foreground">{step.description}</p>
              </li>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Benefits() {
  return (
    <section aria-labelledby="freelancer-benefits-heading" className="border-t border-border">
      <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 md:py-24">
        <SectionHeading eyebrow="What you get" title="Built so freelancers get paid, not chased" />
        <Reveal className="mt-10">
          <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
            {FREELANCER_BENEFITS.map((benefit) => (
              <li key={benefit} className="flex items-start gap-2.5 rounded-xl border border-border bg-card p-4 text-sm font-medium">
                <CircleCheck size={17} className="mt-0.5 shrink-0 text-green" aria-hidden="true" />
                {benefit}
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section aria-labelledby="freelancer-faq-heading" className="border-t border-border bg-card">
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 md:py-24">
        <SectionHeading eyebrow="FAQ" title="Questions freelancers ask" />
        <Reveal className="mt-10">
          <FaqAccordion faqs={FREELANCER_FAQS} />
        </Reveal>
      </div>
    </section>
  );
}
