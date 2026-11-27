'use client';

import React, { useState, useEffect } from 'react';
import { X, Copy } from 'lucide-react';
import { useViewport } from '../../hooks/useViewport';
import { cn } from '@/lib/utils';

/* ---- Checkbox row (declared outside to avoid react-hooks/static-components) ---- */
function CheckRow({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label
      className={cn(
        'flex min-h-11 select-none items-center gap-2.5 rounded-btn border-[1.5px] px-3.5 py-2.5 transition-colors duration-150',
        disabled ? 'cursor-not-allowed border-line-soft bg-line-soft opacity-50' : 'cursor-pointer border-border bg-card',
      )}
    >
      <span
        className={cn(
          'flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border-2 transition-colors duration-150',
          checked ? 'border-primary bg-primary' : 'border-border bg-card',
        )}
      >
        {checked && (
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M2.5 6L5 8.5L9.5 3.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={e => onChange(e.target.checked)}
        className="absolute size-0 opacity-0"
      />
      <span className="text-sm leading-tight text-foreground">
        {label}
      </span>
    </label>
  );
}

interface DuplicateTaskDialogProps {
  taskName: string;
  hasSubtasks: boolean;
  hasComments: boolean;
  hasAttachments: boolean;
  onConfirm: (opts: {
    includeSubtasks: boolean;
    includeComments: boolean;
    includeAttachments: boolean;
  }) => void;
  onCancel: () => void;
}

export function DuplicateTaskDialog({
  taskName, hasSubtasks, hasComments, hasAttachments, onConfirm, onCancel,
}: DuplicateTaskDialogProps) {
  const { isMobile } = useViewport();
  const [includeSubtasks, setIncludeSubtasks] = useState(true);
  const [includeComments, setIncludeComments] = useState(true);
  const [includeAttachments, setIncludeAttachments] = useState(true);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onCancel(); }
    };
    window.addEventListener('keydown', handleEsc, true);
    return () => window.removeEventListener('keydown', handleEsc, true);
  }, [onCancel]);

  function handleConfirm() {
    onConfirm({ includeSubtasks, includeComments, includeAttachments });
  }

  /* ---- Shared inner content ---- */
  const inner = (
    <>
      <div className="mb-1 flex items-start justify-between">
        <div className="flex min-w-0 items-center gap-2.5 pr-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-btn bg-accent">
            <Copy size={18} className="text-primary" />
          </span>
          <h3 className="m-0 line-clamp-2 text-base font-bold leading-tight text-foreground">
            Duplicate "{taskName}"
          </h3>
        </div>
        {!isMobile && (
          <button onClick={onCancel} className="flex cursor-pointer items-center justify-center rounded-md border-0 bg-none p-1 text-muted-foreground"><X size={18} /></button>
        )}
      </div>
      <p className="mb-5 mt-2 text-[13.5px] leading-[1.45] text-muted-foreground">Choose what to include in the duplicate.</p>
      <div className="mb-6 flex flex-col gap-2">
        <CheckRow label="Include subtasks" checked={includeSubtasks} disabled={!hasSubtasks} onChange={setIncludeSubtasks} />
        <CheckRow label="Include comments" checked={includeComments} disabled={!hasComments} onChange={setIncludeComments} />
        <CheckRow label="Include attachments" checked={includeAttachments} disabled={!hasAttachments} onChange={setIncludeAttachments} />
      </div>
      <div className="flex justify-end gap-2.5">
        <button onClick={onCancel} className="min-h-11 cursor-pointer rounded-btn border-[1.5px] border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground">
          Cancel
        </button>
        <button onClick={handleConfirm} className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-btn border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white">
          <Copy size={15} /> Duplicate
        </button>
      </div>
    </>
  );

  if (isMobile) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col justify-end">
        <div onClick={onCancel} className="absolute inset-0 bg-[rgba(31,33,36,0.5)] backdrop-blur-[4px]" />
        <div className="relative max-h-[85vh] overflow-y-auto rounded-t-[20px] bg-card px-5 pt-2 pb-[90px]">
          <div className="mx-auto mb-4 mt-1 h-1 w-9 rounded-sm bg-border" />
          {inner}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div onClick={onCancel} className="absolute inset-0 bg-[rgba(31,33,36,0.5)] backdrop-blur-[4px]" />
      <div className="relative w-[min(420px,92vw)] rounded-2xl bg-card p-6 shadow-card-lg">
        {inner}
      </div>
    </div>
  );
}
