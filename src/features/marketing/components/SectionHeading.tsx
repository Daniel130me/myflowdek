import React from 'react';
import { Reveal } from './Reveal';

/**
 * Shared section heading for the marketing pages: small eyebrow label, big
 * headline and an optional supporting line. Reveals on scroll.
 */
export function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'center',
}: {
  eyebrow: string;
  title: string;
  description?: string;
  align?: 'center' | 'left';
}) {
  const alignment = align === 'center' ? 'items-center text-center' : 'items-start text-left';

  return (
    <Reveal className={`flex flex-col gap-4 ${alignment}`}>
      <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-accent px-3 py-1 text-xs font-semibold uppercase tracking-wider text-accent-dark">
        {eyebrow}
      </span>
      <h2 className="max-w-2xl text-balance text-3xl font-extrabold tracking-[-0.8px] sm:text-4xl">{title}</h2>
      {description && <p className="max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">{description}</p>}
    </Reveal>
  );
}
