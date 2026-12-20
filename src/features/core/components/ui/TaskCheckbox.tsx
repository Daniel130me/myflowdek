'use client';

import React from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface TaskCheckboxProps {
  done: boolean;
  onToggle: (e: React.MouseEvent) => void;
  size?: number;
  disabled?: boolean;
}

export function TaskCheckbox({ done, onToggle, size = 18, disabled = false }: TaskCheckboxProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={done ? 'Mark incomplete' : 'Mark complete'}
      aria-pressed={done}
      onClick={onToggle}
      style={{ width: size, height: size, minWidth: size }} // dynamic value from props
      className={cn(
        'flex shrink-0 cursor-pointer items-center justify-center rounded-full border-2 p-0 transition-colors duration-150',
        done ? 'border-green bg-green' : 'border-muted-foreground bg-transparent',
        disabled && 'cursor-not-allowed',
      )}
      title={done ? 'Mark incomplete' : 'Mark complete'}
    >
      {done && <Check size={size * 0.6} className="text-white dark:text-background" strokeWidth={3} />}
    </button>
  );
}
