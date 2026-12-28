'use client';

import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/**
 * Full-screen filter sheet for phones.
 *
 * A floating filter box on a phone covers the page yet still cuts off its
 * last sections, so filter panels switch to this sheet below the mobile
 * breakpoint (their desktop dropdowns stay as they are):
 *   - a fixed header with the title, the active count and a close button,
 *   - a body that scrolls on its own,
 *   - a fixed footer with "Clear all" and a button that closes the sheet.
 *
 * Filters apply as soon as they are tapped, so the footer's main button only
 * closes the sheet; the header shows how many filters are on.
 *
 * It renders into document.body: the callers sit inside positioned bars with
 * their own z-index, which would otherwise trap the sheet under the bottom
 * navigation. Safe areas (notch, home indicator) pad the header and footer.
 */

interface FilterSheetProps {
  title: string;
  icon?: React.ReactNode;
  activeCount: number;
  onClose: () => void;
  onClear: () => void;
  children: React.ReactNode;
}

export function FilterSheet({ title, icon, activeCount, onClose, onClear, children }: FilterSheetProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  // onClose may be a new function on every render; keep the effect below stable.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    // Return focus to whatever opened the sheet once it closes.
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();

    // The page behind a full-screen sheet must not scroll under the finger.
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      root.style.overflow = previousOverflow;
      opener?.focus();
    };
  }, []);

  const titleId = `filter-sheet-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      // Above the bottom navigation (z-40) and the top bars.
      className="fixed inset-0 z-[70] flex flex-col bg-card text-card-foreground animate-motion-rise-in"
    >
      <header className="flex shrink-0 items-center justify-between border-b border-border px-4 pt-[calc(12px+env(safe-area-inset-top,0px))] pb-3">
        <div className="flex items-center gap-2">
          {icon}
          <h2 id={titleId} className="m-0 text-base font-bold text-foreground">{title}</h2>
          {activeCount > 0 && (
            <span className="min-w-[20px] rounded-full bg-primary px-[7px] py-px text-center text-xs font-bold text-primary-foreground">
              {activeCount}
            </span>
          )}
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label={`Close ${title.toLowerCase()}`}
          className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-foreground hover:bg-muted"
        >
          <X size={20} />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>

      <footer className="flex shrink-0 gap-3 border-t border-border bg-card px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))]">
        <button
          type="button"
          onClick={onClear}
          disabled={activeCount === 0}
          className="min-h-11 flex-1 cursor-pointer rounded-btn border-[1.5px] border-border bg-card text-sm font-semibold text-foreground disabled:cursor-default disabled:opacity-50"
        >
          Clear all
        </button>
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 flex-1 cursor-pointer rounded-btn border-0 bg-primary text-sm font-semibold text-primary-foreground"
        >
          Show results
        </button>
      </footer>
    </div>,
    document.body,
  );
}
