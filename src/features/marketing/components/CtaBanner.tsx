import React from 'react';
import Link from 'next/link';
import { ArrowRight, CreditCard, FolderSync, Sparkles } from 'lucide-react';
import { routes } from '@/shared/navigation/routes';
import { PRIMARY_BUTTON } from '../buttons';
import { Reveal } from './Reveal';

/**
 * The closing call-to-action panel used at the bottom of every marketing
 * page. A dark gradient slab with a glow, the free-for-everyone promise and
 * one clear button. Its top padding keeps the panel clear of the section
 * above it on every page.
 */
export function CtaBanner({
  title = 'Ready to get your projects moving?',
  description = 'Create your workspace in minutes. Free for everyone — no credit card, no plan to pick, and your files stay in your own cloud.',
  primaryHref = routes.signup(),
  primaryLabel = 'Get started free',
}: {
  title?: string;
  description?: string;
  /** Where the button goes; the freelancer page sends people to the freelancer sign-up. */
  primaryHref?: string;
  primaryLabel?: string;
}) {
  return (
    <section className="px-4 pt-10 pb-20 sm:px-6 md:pt-14 md:pb-24">
      <Reveal className="mx-auto max-w-6xl">
        <div className="relative overflow-hidden rounded-3xl bg-linear-to-br from-[#241a12] via-[#2b2016] to-[#1c150e] px-6 py-14 text-center sm:px-12 md:py-16">
          {/* Decorative brand glow + dot texture (hidden from screen readers). */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            <div className="absolute -top-24 left-1/2 h-64 w-[32rem] -translate-x-1/2 rounded-full bg-[#FE8029]/25 blur-3xl" />
            <div className="absolute -bottom-32 -right-16 h-56 w-56 rounded-full bg-[#F59E0B]/15 blur-3xl" />
            <div className="absolute inset-0 opacity-[0.14] [background-image:radial-gradient(rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:22px_22px]" />
          </div>

          <div className="relative flex flex-col items-center gap-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white/90">
              <Sparkles size={14} aria-hidden="true" />
              Free for everyone during launch
            </span>
            <h2 className="max-w-2xl text-balance text-3xl font-extrabold tracking-[-0.8px] text-white sm:text-4xl">{title}</h2>
            <p className="max-w-xl text-pretty text-base leading-relaxed text-white/75">{description}</p>
            <div className="mt-2 flex flex-col items-center gap-3 sm:flex-row">
              <Link href={primaryHref} className={`${PRIMARY_BUTTON} w-full sm:w-auto`}>
                {primaryLabel}
                <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
              <div className="flex items-center gap-4 text-xs text-white/70">
                <span className="inline-flex items-center gap-1.5">
                  <CreditCard size={14} aria-hidden="true" />
                  No credit card
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <FolderSync size={14} aria-hidden="true" />
                  Files stay in your cloud
                </span>
              </div>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
