'use client';

import React from 'react';
import { Plus, X } from 'lucide-react';
import type { CustomColumn } from '@/features/flowdeck/model';
import { selectClasses, popoverRowClasses } from '../ui/styles';
import { cn } from '@/lib/utils';

export function ColumnManager({ projectId, customCols, onAddColumn, onRemoveColumn }: { projectId: string; customCols: CustomColumn[]; onAddColumn: (projectId: string, def: CustomColumn) => void; onRemoveColumn: (projectId: string, key: string) => void }) {
  const [adding, setAdding] = React.useState(false);
  const [label, setLabel] = React.useState('');
  const [type, setType] = React.useState<CustomColumn['type']>('text');

  function submit() {
    if (!label.trim()) return;
    onAddColumn(projectId, { key: 'custom_' + Math.random().toString(36).slice(2, 8), label: label.trim(), type });
    setLabel(''); setType('text'); setAdding(false);
  }

  return (
    <div className="w-full min-w-0 max-w-[440px]">
      <div className="mb-1.5 text-[11px] font-bold text-muted-foreground">CUSTOM COLUMNS</div>
      {customCols.length === 0 && <div className="mb-2 text-xs text-muted-foreground">None yet.</div>}
      {customCols.map(c => (
        <div key={c.key} className="flex items-center justify-between px-0.5 py-1.5 text-xs">
          <span>{c.label} <span className="text-[11px] text-muted-foreground">({c.type})</span></span>
          <button onClick={() => onRemoveColumn(projectId, c.key)} className="cursor-pointer border-0 bg-transparent p-1 text-muted-foreground"><X size={13} /></button>
        </div>
      ))}
      <div className="my-2 h-px bg-border" />
      {!adding ? (
        <button onClick={() => setAdding(true)} className={cn(popoverRowClasses, 'font-bold text-primary')}>
          <Plus size={13} /> Add column
        </button>
      ) : (
        <div>
          <input autoFocus placeholder="Column name" value={label} onChange={e => setLabel(e.target.value)} className={cn(selectClasses, 'mb-1.5 min-h-[38px] text-[13px]')} />
          <select value={type} onChange={e => setType(e.target.value as CustomColumn['type'])} className={cn(selectClasses, 'mb-1.5 min-h-[38px] text-[13px]')}>
            <option value="text">Text</option>
            <option value="number">Number</option>
            <option value="date">Date</option>
          </select>
          <button onClick={submit} disabled={!label.trim()} className={cn(
            'min-h-10 w-full rounded-btn border-0 py-2 text-[13px] font-bold',
            label.trim() ? 'cursor-pointer bg-primary text-primary-foreground' : 'cursor-not-allowed bg-muted text-muted-foreground',
          )}>
            Add
          </button>
        </div>
      )}
    </div>
  );
}
