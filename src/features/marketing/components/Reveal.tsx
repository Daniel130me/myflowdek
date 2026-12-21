'use client';

import React from 'react';
import { motion, useReducedMotion, type Variants } from 'framer-motion';

/**
 * Scroll-reveal primitives for the marketing pages.
 *
 * Everything reveals with a short fade-and-rise the first time it enters
 * the viewport, and only once — sections never re-animate while reading.
 * For visitors with reduced motion enabled the motion is stripped and only
 * a plain fade remains (no vertical travel, no stagger delay).
 */

const EASE = [0.21, 0.47, 0.32, 0.98] as const;

/** Fade-and-rise wrapper. Renders a plain div until it scrolls into view. */
export function Reveal({
  children,
  className,
  delay = 0,
  y = 28,
}: {
  children: React.ReactNode;
  className?: string;
  /** Seconds to wait before starting — use to sequence siblings. */
  delay?: number;
  /** Starting offset in px. */
  y?: number;
}) {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return (
      <motion.div className={className} initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true, margin: '-64px' }} transition={{ duration: 0.4 }}>
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-64px' }}
      transition={{ duration: 0.65, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

const containerVariants: Variants = {
  hidden: {},
  visible: (gap: number) => ({ transition: { staggerChildren: gap } }),
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE } },
};

/**
 * Parent that staggers its <StaggerItem> children as the group scrolls in.
 * Pass the items as direct children so the variant propagation reaches them.
 */
export function Stagger({ children, className, gap = 0.08 }: { children: React.ReactNode; className?: string; gap?: number }) {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div className={className} variants={containerVariants} custom={gap} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-48px' }}>
      {children}
    </motion.div>
  );
}

/** One child inside a <Stagger>; must be a direct child for variants to chain. */
export function StaggerItem({ children, className }: { children: React.ReactNode; className?: string }) {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div className={className} variants={itemVariants}>
      {children}
    </motion.div>
  );
}

/** Slow vertical float for decorative chips. No-ops under reduced motion. */
export function FloatingChip({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      animate={{ y: [0, -8, 0] }}
      transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut', delay }}
    >
      {children}
    </motion.div>
  );
}
