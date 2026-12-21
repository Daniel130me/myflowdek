import React from 'react';
import Link from 'next/link';
import { ArrowRight, BadgeCheck, Banknote, Mail, UserRound } from 'lucide-react';
import { routes } from '@/shared/navigation/routes';
import { PRIMARY_BUTTON, GHOST_LINK } from '../buttons';
import { Reveal } from './Reveal';

/** The three promises, each one a thing the product does today. */
const POINTS = [
  { icon: UserRound, title: 'A profile in minutes', description: 'Say what you do, your skills and your rate. No workspace needed.' },
  { icon: Mail, title: 'Work comes to you', description: 'Teams invite you to their tasks, and you can send proposals for open work.' },
  { icon: Banknote, title: 'Paid to your bank', description: 'Money is held safely while you work and paid out in naira when it is approved.' },
] as const;

/**
 * "Earn as a freelancer" section for the landing and features pages: tells
 * visitors they can make money on Swifter Manager and sends them to the
 * freelancer sign-up (or the full freelancer page).
 */
export function FreelancerBand() {
  return (
    <section aria-labelledby="freelancer-band-heading" className="border-t border-border bg-card">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 md:py-20 lg:grid-cols-[1fr_1.1fr]">
        <Reveal>
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-accent px-3 py-1 text-xs font-semibold text-accent-dark">
            <BadgeCheck size={14} aria-hidden="true" />
            For freelancers
          </span>
          <h2 id="freelancer-band-heading" className="mt-4 text-balance text-3xl font-extrabold tracking-[-0.8px] sm:text-4xl">
            Good at what you do? Get paid for it here.
          </h2>
          <p className="mt-4 text-pretty text-base leading-relaxed text-muted-foreground">
            Teams on Swifter Manager hire outside professionals for the tasks they need help with. Join as a
            freelancer, get invited to real work and get paid straight to your bank.
          </p>
          <div className="mt-6 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <Link href={routes.signupAsFreelancer()} className={`${PRIMARY_BUTTON} w-full sm:w-auto`}>
              Join as a freelancer
              <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
            <Link href={routes.freelancers()} className={GHOST_LINK}>
              How it works for freelancers
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </Reveal>
        <Reveal delay={0.12}>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {POINTS.map(({ icon: Icon, title, description }) => (
              <li key={title} className="flex items-start gap-3.5 rounded-2xl border border-border bg-background p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                  <Icon size={19} aria-hidden="true" />
                </span>
                <div>
                  <h3 className="m-0 text-base font-bold">{title}</h3>
                  <p className="m-0 mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
