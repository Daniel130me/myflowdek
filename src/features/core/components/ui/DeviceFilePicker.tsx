'use client';

import React from 'react';
import { Upload } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MAX_UPLOAD_MB } from '@/shared/files/upload-rules';

/**
 * "Choose files or drop them here" control for files on the person's own
 * device. It only hands the chosen files to `onSelect`; validation and the
 * upload itself belong to the caller (see uploadTaskFiles).
 */
export function DeviceFilePicker({ onSelect, disabled = false, busy = false }: {
  onSelect: (files: File[]) => void;
  disabled?: boolean;
  /** Shows "Uploading…" while the caller is sending files. */
  busy?: boolean;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = React.useState(false);
  const inactive = disabled || busy;

  const hand = (list: FileList | null) => {
    if (!inactive && list && list.length > 0) onSelect(Array.from(list));
  };

  return (
    <div
      onDragOver={(event) => { event.preventDefault(); if (!inactive) setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => { event.preventDefault(); setDragging(false); hand(event.dataTransfer.files); }}
      className={cn(
        'flex flex-col items-center gap-1 rounded-btn border-[1.5px] border-dashed px-3 py-3 text-center transition-colors',
        dragging ? 'border-primary bg-accent' : 'border-border bg-card',
        inactive && 'opacity-60',
      )}
    >
      <button
        type="button"
        disabled={inactive}
        onClick={() => inputRef.current?.click()}
        className="flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-primary disabled:cursor-not-allowed"
      >
        <Upload size={14} aria-hidden="true" />
        {busy ? 'Uploading…' : 'Upload from this device'}
      </button>
      <span className="text-[11px] text-muted-foreground">or drop files here · up to {MAX_UPLOAD_MB} MB each</span>
      <input
        ref={inputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(event) => { hand(event.target.files); event.target.value = ''; }}
      />
    </div>
  );
}
