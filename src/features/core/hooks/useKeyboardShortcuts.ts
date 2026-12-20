'use client';

import { useEffect, useCallback, useRef } from 'react';
import { useConfirmDialog } from '../components/ui';

export interface KeyboardShortcutsOptions {
  /** True on /projects/:id/sheet — scopes grid-only shortcuts (Alt+Arrow). */
  isSheetRoute: boolean;
  searchQuery: string;
  selectedIds: Set<string>;
  onToggleComplete: (id: string) => void;
  onIndent: () => void;
  onOutdent: () => void;
  onDelete: () => void;
  onShowNewTask: () => void;
  onSearchFocus: () => void;
  onShowShortcuts: () => void;
  onOpenCommandPalette: () => void;
  onDuplicate?: () => void;
}

/** Check if the event target is a text-editable element */
function isEditable(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return false;
}

/** Check for Mac vs other platforms */
function isMeta(e: KeyboardEvent): boolean {
  return e.metaKey || e.ctrlKey;
}

export function useKeyboardShortcuts(opts: KeyboardShortcutsOptions): void {
  // Shared styled confirm dialog (audit Table 7.1) — one idiom app-wide.
  const confirmDialog = useConfirmDialog();
  // Keep a ref so the effect always reads the latest values without re-subscribing
  const ref = useRef(opts);
  useEffect(() => { ref.current = opts; });
  const confirmRef = useRef(confirmDialog);
  useEffect(() => { confirmRef.current = confirmDialog; });

  const handler = useCallback((e: KeyboardEvent) => {
    const o = ref.current;
    const editable = isEditable(e.target);

    /* ---------- Cmd+K → command palette (works even inside inputs) ---------- */
    if (isMeta(e) && e.key === 'k') {
      e.preventDefault();
      o.onOpenCommandPalette();
      return;
    }
    /* ---------- Cmd+D → duplicate selected task ---------- */
    if (isMeta(e) && e.key === 'd' && !e.shiftKey) {
      e.preventDefault();
      o.onDuplicate?.();
      return;
    }

    // All shortcuts below only fire when NOT in an editable element
    if (editable) return;

    /* ---------- `/` → focus search ---------- */
    if (e.key === '/') {
      e.preventDefault();
      o.onSearchFocus();
      return;
    }

    /* ---------- `?` → show shortcuts cheat sheet ---------- */
    if (e.key === '?') {
      e.preventDefault();
      o.onShowShortcuts();
      return;
    }

    /* ---------- `Space` → toggle complete on first selected ---------- */
    if (e.key === ' ' && !e.shiftKey && !isMeta(e)) {
      if (o.selectedIds.size > 0) {
        e.preventDefault();
        const firstId = [...o.selectedIds][0];
        o.onToggleComplete(firstId);
        return;
      }
    }

    /* ---------- `1/2/3/4` → set priority (urgent/high/medium/low) ---------- */
    if (['1', '2', '3', '4'].includes(e.key) && !isMeta(e) && !e.shiftKey) {
      if (o.selectedIds.size > 0) {
        e.preventDefault();
        // Priority mapping: 1=urgent, 2=high, 3=medium, 4=low
        const priorityMap: Record<string, string> = { '1': 'urgent', '2': 'high', '3': 'medium', '4': 'low' };
        // We dispatch a custom event so the page handler can pick it up and apply
        // the priority change via the store's updateTask.
        // The hook consumer is expected to listen for this event.
        window.dispatchEvent(new CustomEvent('swifter-manager:set-priority', {
          detail: { priority: priorityMap[e.key] },
        }));
        return;
      }
    }

    /* ---------- Alt+Arrow → indent / outdent (Sheet grid only, with selection) ----------
     * Plain Tab and Shift+Tab are never intercepted: they must keep driving
     * native focus navigation everywhere in the app (WCAG 2.1 — 2.1.1 Keyboard,
     * 2.1.2 No Keyboard Trap). Grid indent/outdent is exposed on Alt+Arrow
     * instead, and only fires where it has meaning: the Sheet grid with at
     * least one task selected. */
    if (e.altKey && !isMeta(e) && o.isSheetRoute && o.selectedIds.size > 0) {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        o.onIndent();
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        o.onOutdent();
        return;
      }
    }

    /* ---------- `Backspace` / `Delete` → delete selected ---------- */
    if (e.key === 'Backspace' || e.key === 'Delete') {
      if (o.selectedIds.size > 0) {
        e.preventDefault();
        const count = o.selectedIds.size;
        // No false promises: deletion is permanent (undo was removed — H-01).
        void confirmRef.current({
          title: `Delete ${count} task${count > 1 ? 's' : ''}?`,
          description: 'This permanently deletes the selected tasks. This cannot be undone.',
          count,
        }).then((ok) => { if (ok) o.onDelete(); });
        return;
      }
    }

    /* ---------- `c` (no modifiers) → create new task ---------- */
    if (e.key === 'c' && !isMeta(e) && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      o.onShowNewTask();
      return;
    }

    /* ---------- `Escape` ----------
     * Modals close themselves: every overlay now renders through the Radix
     * Dialog-based Modal primitive (audit H-23), which owns Escape via its
     * content. The global handler deliberately stays out of the way. */
    if (e.key === 'Escape') {
      return;
    }
  }, []);

  useEffect(() => {
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handler]);
}
