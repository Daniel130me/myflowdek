'use client';

import type { ReactNode } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { Modal } from '../ui/Modal';

/** Shared full-screen task surface. One scrolling body, persistent controls. */
export function TaskWorkspace({ title, subtitle, onClose, actions, footer, children, busy = false }: {
  title: string; subtitle?: string; onClose: () => void; actions?: ReactNode; footer?: ReactNode; children: ReactNode; busy?: boolean;
}) {
  return (
    <Modal open onClose={() => { if (!busy) onClose(); }} label={title} variant="full" zIndex={70} className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      <header className="relative z-20 shrink-0 border-b border-border bg-card">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3 px-4 py-3 sm:px-8">
          <button type="button" onClick={onClose} disabled={busy} aria-label="Back to project" className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border text-foreground hover:bg-muted disabled:opacity-50"><ArrowLeft size={20}/></button>
          <div className="min-w-0 flex-1 basis-32"><h1 className="text-lg font-bold sm:text-xl">{title}</h1>{subtitle && <p className="break-words text-xs text-muted-foreground">{subtitle}</p>}</div>
          {actions}
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close task workspace" className="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"><X size={20}/></button>
        </div>
      </header>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain"><div className="mx-auto min-w-0 max-w-[1600px] px-3 py-5 sm:px-8 sm:py-7">{children}</div></div>
      {footer && <footer className="relative z-20 shrink-0 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]"><div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-end gap-3 px-4 py-3 sm:px-8">{footer}</div></footer>}
    </Modal>
  );
}

export function TaskWorkspaceSection({ title, children }: { title: string; children: ReactNode }) {
  return <section className="min-w-0 max-w-full break-words rounded-2xl border border-border bg-card p-3 sm:p-6"><h2 className="mb-4 text-base font-bold text-foreground">{title}</h2>{children}</section>;
}
