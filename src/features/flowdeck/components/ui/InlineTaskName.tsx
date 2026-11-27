'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { cn } from '@/lib/utils';

interface InlineTaskNameProps {
  name: string;
  isDone?: boolean;
  /** Caller-provided dynamic values (kept for compatibility; prefer className). */
  style?: React.CSSProperties;
  className?: string;
  onSave: (newName: string) => void;
  onOpenTask?: () => void;
}

export function InlineTaskName({ name, isDone = false, style, className, onSave, onOpenTask }: InlineTaskNameProps) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setValue(name); }, [name]);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const commit = useCallback(() => {
    const trimmed = value.trim();
    if (trimmed && trimmed !== name) {
      onSave(trimmed);
    } else {
      setValue(name);
    }
    setEditing(false);
  }, [value, name, onSave]);

  const cancel = useCallback(() => {
    setValue(name);
    setEditing(false);
  }, [name]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Enter') { commit(); }
    else if (e.key === 'Escape') { cancel(); }
  }, [commit, cancel]);

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={value}
        onChange={e => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={handleKeyDown}
        onDoubleClick={e => e.stopPropagation()}
        style={style}
        className={cn(TASK_NAME_CLASSES, 'cursor-text rounded border-[1.5px] border-primary bg-card px-1 py-px shadow-[0_0_0_3px_rgba(254,128,41,0.12)] outline-none', className)}
      />
    );
  }

  return (
    <div
      onClick={onOpenTask}
      onDoubleClick={(e) => { e.stopPropagation(); setEditing(true); }}
      style={style}
      className={cn(TASK_NAME_CLASSES, 'cursor-pointer', className)}
    >
      {name}
    </div>
  );
}

const TASK_NAME_CLASSES = 'font-semibold leading-tight text-foreground';
