'use client';

import React from 'react';
import { X, Search, Plus, CheckCircle2, Indent, Outdent, Trash2, Keyboard, Flag, CircleHelp } from 'lucide-react';
import { useViewport } from '../../hooks/useViewport';
import { Modal } from './Modal';

interface ShortcutEntry {
  keys: string;
  label: string;
  icon?: React.ReactNode;
  separator?: boolean;
}

const SHORTCUTS: ShortcutEntry[] = [
  { keys: '/', label: 'Focus search', icon: <Search size={15} /> },
  { keys: '?', label: 'Show this cheat sheet', icon: <CircleHelp size={15} /> },
  { keys: 'c', label: 'Create new task', icon: <Plus size={15} /> },
  { keys: 'Space', label: 'Toggle complete (selected task)', icon: <CheckCircle2 size={15} /> },
  { keys: '1', label: 'Set priority → Urgent', icon: <Flag size={15} className="text-red" /> },
  { keys: '2', label: 'Set priority → High', icon: <Flag size={15} className="text-amber" /> },
  { keys: '3', label: 'Set priority → Medium', icon: <Flag size={15} className="text-teal" /> },
  { keys: '4', label: 'Set priority → Low', icon: <Flag size={15} className="text-muted-foreground" /> },
  { keys: 'Alt + \u2192', label: 'Indent selected tasks (Sheet)', icon: <Indent size={15} /> },
  { keys: 'Alt + \u2190', label: 'Outdent selected tasks (Sheet)', icon: <Outdent size={15} /> },
  { keys: 'Backspace / Del', label: 'Delete selected tasks', icon: <Trash2 size={15} /> },
  { keys: 'Esc', label: 'Close modal / dismiss', icon: <Keyboard size={15} />, separator: true },
];

/**
 * Keyboard cheat sheet (audit H-23). Rendered through the Radix-backed
 * Modal primitive — Escape genuinely closes the dialog (the promise the
 * cheat sheet itself makes), focus is trapped while open and restored on
 * close, background scroll locks, and screen readers announce a dialog.
 */
export function KeyboardShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { isMobile } = useViewport();

  const list = (
    <div className="flex flex-col gap-0.5">
      {SHORTCUTS.map((s, i) => (
        <div key={i}>
          {s.separator && i > 0 && <div className="my-2.5 h-px bg-line-soft" />}
          <div className="flex min-h-10 items-center justify-between py-2">
            <div className="flex items-center gap-2.5">
              <span className="flex w-5 items-center justify-center text-ink-faint">{s.icon}</span>
              <span className="text-sm text-foreground">{s.label}</span>
            </div>
            <span className="whitespace-nowrap rounded-md bg-muted px-2 py-[3px] text-xs text-muted-foreground">{s.keys}</span>
          </div>
        </div>
      ))}
    </div>
  );

  if (isMobile) {
    return (
      <Modal open={open} onClose={onClose} label="Keyboard shortcuts" variant="bottom-sheet" zIndex={50}>
        <div className="mx-auto mb-4 mt-1 h-1 w-9 rounded-sm bg-border" />
        <div className="mb-4 flex items-center justify-between">
          <h3 className="m-0 flex items-center gap-2 text-lg">
            <Keyboard size={18} className="text-muted-foreground" />
            Keyboard shortcuts
          </h3>
          <button onClick={onClose} aria-label="Close" className="cursor-pointer border-0 bg-none p-1"><X size={18} /></button>
        </div>
        {list}
        <p className="mt-4 text-center text-xs text-ink-faint">
          Shortcuts only work outside text inputs
        </p>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      label="Keyboard shortcuts"
      variant="center"
      zIndex={50}
      className="w-[min(520px,92vw)] max-h-[85vh] p-6"
    >
      {/* Header */}
      <div className="mb-5 flex items-center justify-between">
        <h3 className="m-0 flex items-center gap-2 text-[17px]">
          <Keyboard size={18} className="text-muted-foreground" />
          Keyboard shortcuts
        </h3>
        <button
          onClick={onClose}
          aria-label="Close"
          className="flex cursor-pointer items-center justify-center rounded-md border-0 bg-none p-1 text-muted-foreground transition-colors duration-150 hover:bg-muted"
        >
          <X size={18} />
        </button>
      </div>

      {/* Shortcuts list — two-column grid on wider screens */}
      <div className="grid grid-cols-2 gap-x-6">
        {SHORTCUTS.map((s, i) => (
          <div key={i}>
            {s.separator && i > 0 && <div className={i < 11 ? 'my-2.5 h-px bg-line-soft' : 'col-span-full my-2.5 h-px bg-line-soft'} />}
            <div className="flex min-h-[38px] items-center justify-between py-[7px]">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex w-[18px] shrink-0 items-center justify-center text-ink-faint">{s.icon}</span>
                <span className="truncate text-[13px] text-foreground">{s.label}</span>
              </div>
              <kbd
                className="shrink-0 whitespace-nowrap rounded-[5px] border border-border bg-muted px-[7px] py-0.5 text-[11px] text-muted-foreground"
              >
                {s.keys}
              </kbd>
            </div>
          </div>
        ))}
      </div>

      {/* Footer hint */}
      <p className="mt-4.5 text-center text-[11.5px] text-ink-faint">
        Shortcuts only fire when not focused on a text input, textarea, or select
      </p>
    </Modal>
  );
}
