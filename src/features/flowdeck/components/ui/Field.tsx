'use client';

import React from 'react';

/**
 * Form field wrapper (audit H-28).
 *
 * Renders a real <label> element wrapping both the caption and the control,
 * so every input inside is implicitly announced by screen readers — the old
 * div-based version left the product's core forms unnamed. Block-level
 * children (divs) remain valid inside a label; interactive controls pick up
 * the association automatically.
 */
export function Field({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="mb-4 block">
      <span className="mb-1.5 block text-xs font-bold tracking-[0.8px] text-muted-foreground uppercase">{label}</span>
      {children}
    </label>
  );
}
