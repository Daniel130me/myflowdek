'use client';

/**
 * Accessible modal primitive (audit H-23).
 *
 * Every hand-rolled overlay in the product used to be a plain fixed-position
 * div: no role=dialog, no focus trap, no focus restore, no scroll lock, and
 * Escape did nothing while the cheat sheet advertised it. This component
 * wraps Radix Dialog so all of those behaviours arrive in one move, and
 * normalises the six layouts the product actually uses.
 *
 * Variants:
 *   center        — classic centered dialog (desktop New Task / Share / cheatsheet)
 *   bottom-sheet  — mobile sheet docked to the bottom edge
 *   left-panel    — drawer sliding from the left edge (mobile nav)
 *   right-panel   — slide-over panel on the right edge (task details)
 *   full          — full-screen takeover (mobile task details)
 *   search        — top-centered palette (global search)
 *
 * Surfaces use `bg-card` (theme-aware). `className` lets callers extend the
 * variant classes via `cn`; `style` remains only for genuinely dynamic values
 * that classes cannot express (e.g. a caller-computed width).
 */
import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type ModalVariant = 'center' | 'bottom-sheet' | 'left-panel' | 'right-panel' | 'full' | 'search';

const OVERLAY_CLASSES =
  'fixed inset-0 bg-[rgba(31,33,36,0.5)] backdrop-blur-[4px] ' +
  'data-[state=open]:animate-motion-fade-in data-[state=closed]:animate-motion-fade-out';

/*
 * How each variant enters and leaves (shared timings in globals.css).
 * Radix keeps the dialog mounted until the closing animation ends, so the
 * exit plays whenever a caller flips `open` to false. Callers that remove
 * the modal outright (`{show && <Modal open />}`) get the entrance only.
 */
const VARIANT_MOTION: Record<ModalVariant, string> = {
  center: 'data-[state=open]:animate-motion-pop-in data-[state=closed]:animate-motion-pop-out',
  'bottom-sheet': 'data-[state=open]:animate-motion-sheet-in data-[state=closed]:animate-motion-sheet-out',
  'left-panel': 'data-[state=open]:animate-motion-slide-in-left data-[state=closed]:animate-motion-slide-out-left',
  'right-panel': 'data-[state=open]:animate-motion-slide-in-right data-[state=closed]:animate-motion-slide-out-right',
  full: 'data-[state=open]:animate-motion-rise-in data-[state=closed]:animate-motion-fade-out',
  search: 'data-[state=open]:animate-motion-drop-in data-[state=closed]:animate-motion-fade-out',
};

const VARIANT_CLASSES: Record<ModalVariant, string> = {
  center:
    'fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-card ' +
    'w-[min(440px,92vw)] max-h-[90vh] overflow-y-auto shadow-card-lg',
  'bottom-sheet':
    'fixed bottom-0 left-0 right-0 rounded-t-[20px] bg-card max-h-[90vh] overflow-y-auto ' +
    'pt-2 px-5 pb-[90px] shadow-[0_-4px_20px_rgba(0,0,0,0.1)]',
  'left-panel':
    'fixed top-0 bottom-0 left-0 bg-card shadow-[4px_0_40px_rgba(0,0,0,0.12)]',
  'right-panel':
    'fixed top-0 bottom-0 right-0 w-[min(440px,100vw)] rounded-l-2xl bg-card overflow-y-auto ' +
    'p-[22px] shadow-[0_20px_40px_rgba(0,0,0,0.12)]',
  full:
    'fixed inset-0 bg-card overflow-y-auto',
  search:
    'fixed top-[10vh] left-1/2 -translate-x-1/2 w-[90%] max-w-[560px] rounded-2xl bg-card ' +
    'shadow-[0_16px_48px_rgba(0,0,0,0.2)] overflow-hidden',
};

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  /**
   * Accessible name for the dialog. Pass either `title` (rendered inside the
   * dialog by the caller) or `label` (visually hidden, for icon-only dialogs
   * whose visible header is not an h2/h3).
   */
  label: string;
  /** id of an element inside the dialog that names it (alternative to label). */
  labelId?: string;
  variant?: ModalVariant;
  zIndex?: number;
  /** Extra classes for the dialog surface (merged after the variant classes). */
  className?: string;
  /** Genuinely dynamic values only (e.g. computed width). Prefer className. */
  style?: CSSProperties;
  children: ReactNode;
}

export function Modal({ open, onClose, label, labelId, variant = 'center', zIndex = 50, className, style, children }: ModalProps) {
  /* ---------- Focus restore ----------
   * Radix puts focus back on the trigger when `open` flips false while the
   * dialog stays mounted. Most callers here unmount the whole modal on close
   * (`{showModal && <SomeModal/>}`), which bypasses Radix's restore and
   * leaves keyboard focus on <body>. Capture the trigger ourselves, at
   * render time — before Radix's child effects move focus into the dialog —
   * and put it back when the dialog closes or unmounts. */
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  if (open && !wasOpenRef.current && typeof document !== 'undefined') {
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
  }
  wasOpenRef.current = open;

  // Close while mounted: restore as part of the commit.
  useEffect(() => {
    if (!open && restoreFocusRef.current) {
      restoreFocusRef.current.focus();
      restoreFocusRef.current = null;
    }
  }, [open]);

  // Unmount while open (caller removes the modal without closing it).
  useEffect(() => () => {
    restoreFocusRef.current?.focus();
  }, []);

  /* ---------- Escape fallback ----------
   * Radix handles Escape on keys that travel through the dialog content.
   * If focus leaks to <body> (scripts, dev overlays, browser quirks), the
   * key never reaches Content and the cheat-sheet's "Esc closes modal"
   * promise silently breaks. Listen at document level but defer to Radix
   * whenever the key is inside the content — that keeps nested dialogs
   * (confirm-inside-detail-panel) closing topmost-only. */
  const contentRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const content = contentRef.current;
      if (content && e.target instanceof Node && content.contains(e.target)) return;
      onClose();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  return (
    <Dialog.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        {/* dynamic: zIndex is a runtime prop; it stays a style value. */}
        <Dialog.Overlay className={OVERLAY_CLASSES} style={{ zIndex }} />
        <Dialog.Content
          ref={contentRef}
          aria-labelledby={labelId}
          aria-label={labelId ? undefined : label}
          // Radix dev-warns when a dialog has neither Description nor an
          // explicit none — every caller here labels via title/label.
          aria-describedby={undefined}
          className={cn('outline-none', VARIANT_CLASSES[variant], VARIANT_MOTION[variant], className)}
          style={{ zIndex, ...style /* dynamic: runtime zIndex + forwarded prop */ }}
        >
          {/* Screen-reader-only title fallback when the caller has no visible heading. */}
          {!labelId && <Dialog.Title className="sr-only">{label}</Dialog.Title>}
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
