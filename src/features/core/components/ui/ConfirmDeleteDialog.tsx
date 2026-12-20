'use client';

import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

/**
 * Shared destructive-action confirmation (audit H-03, Table 7.1).
 *
 * Every delete path routes through this dialog so no mouse-driven delete is
 * instantaneous anymore. Bulk deletes require typing DELETE; a caller can
 * demand an exact phrase instead (workspace delete types the workspace
 * name). deletion is permanent (undo/redo was removed as dishonest, audit
 * H-01), so the copy must never promise otherwise.
 */
export function ConfirmDeleteDialog({
  open,
  onOpenChange,
  title,
  description,
  count,
  requireTyped,
  confirmLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  /** Number of items about to be deleted. >1 requires typing DELETE. */
  count: number;
  /** Exact phrase the user must type to enable the confirm button. */
  requireTyped?: string;
  confirmLabel?: string;
  onConfirm: () => void;
}) {
  const bulk = count > 1;
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (!open) setTyped('');
  }, [open]);

  const phrase = requireTyped ?? (bulk ? 'DELETE' : null);
  const confirmed = !phrase || typed.trim().toUpperCase() === phrase.toUpperCase();
  const heading = title ?? `Delete ${count} task${count === 1 ? '' : 's'}?`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[400px]">
        <DialogHeader>
          <DialogTitle>{heading}</DialogTitle>
          <DialogDescription>
            {description ?? `This will permanently delete ${count} task${count === 1 ? '' : 's'}. This cannot be undone.`}
          </DialogDescription>
        </DialogHeader>
        {phrase && (
          <div className="mt-1">
            <label htmlFor="confirm-delete-typed" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Type <span className="font-extrabold">{phrase}</span> to confirm
            </label>
            <input
              id="confirm-delete-typed"
              value={typed}
              onChange={e => setTyped(e.target.value)}
              placeholder={phrase}
              autoComplete="off"
              className="box-border w-full rounded-btn border border-border px-3 py-2.5 text-sm outline-none"
            />
          </div>
        )}
        <DialogFooter className="mt-3">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="cursor-pointer rounded-btn border border-border bg-card px-4 py-[9px] text-[13px] font-semibold text-foreground"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!confirmed}
            onClick={() => { onConfirm(); onOpenChange(false); }}
            className={cn(
              'rounded-btn border-0 px-4 py-[9px] text-[13px] font-bold text-white',
              confirmed ? 'cursor-pointer bg-red' : 'cursor-not-allowed bg-border',
            )}
          >
            {confirmLabel ?? `Delete ${count > 1 ? `${count} tasks` : 'task'}`}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
