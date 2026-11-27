'use client';

import React, { useState } from 'react';
import { X, Plus, Trash2, Type, Hash, Calendar, List } from 'lucide-react';
import { useViewport } from '../../hooks/useViewport';
import { selectClasses } from '../ui/styles';
import { cn } from '@/lib/utils';
import type { CustomColumn } from '@/features/flowdeck/model';

interface CustomFieldsModalProps {
  columns: CustomColumn[];
  onAdd: (col: CustomColumn) => void;
  onRemove: (key: string) => void;
  /** Label-only rename. Must never delete-then-recreate: that cascade wiped
   *  every stored value for the field (audit C-02). */
  onRename: (key: string, label: string) => void;
  onClose: () => void;
}

const TYPE_OPTIONS = [
  { value: 'text' as const, label: 'Text', icon: Type, desc: 'Short text input' },
  { value: 'number' as const, label: 'Number', icon: Hash, desc: 'Numeric values' },
  { value: 'date' as const, label: 'Date', icon: Calendar, desc: 'Date picker' },
  { value: 'select' as const, label: 'Dropdown', icon: List, desc: 'Pick from options' },
];

/* Shared class strings for the mobile/desktop copies below. */
const SECTION_LABEL = 'text-xs font-semibold uppercase tracking-[0.5px] text-muted-foreground';
const FIELD_LABEL = 'mb-1 block text-xs font-semibold text-foreground';
const TYPE_TILE = 'flex cursor-pointer rounded-btn border-[1.5px] px-3 py-2.5 text-left transition-colors duration-150';

export function CustomFieldsModal({ columns, onAdd, onRemove, onRename, onClose }: CustomFieldsModalProps) {
  const { isMobile } = useViewport();
  const [label, setLabel] = useState('');
  const [type, setType] = useState<CustomColumn['type']>('text');
  const [options, setOptions] = useState('');
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');

  function handleAdd() {
    if (!label.trim()) return;
    const key = 'cf_' + label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') + '_' + Math.random().toString(36).slice(2, 5);
    const opts = type === 'select' ? options.split(',').map(o => o.trim()).filter(Boolean) : undefined;
    onAdd({ key, label: label.trim(), type, options: opts });
    setLabel('');
    setOptions('');
  }

  function startEdit(col: CustomColumn) {
    setEditingKey(col.key);
    setEditLabel(col.label);
  }

  function saveEdit(key: string) {
    if (!editLabel.trim()) return;
    // Label-only rename (PATCH). The previous delete-then-create approach
    // cascaded away every TaskCustomFieldValue ever stored for this field.
    onRename(key, editLabel.trim());
    setEditingKey(null);
    setEditLabel('');
  }

  const modalContent = (
    <>
      <div className="mb-5 flex items-center justify-between">
        <h3 className="m-0 text-[17px] font-bold">Custom Fields</h3>
        <button onClick={onClose} className="cursor-pointer border-0 bg-transparent p-1"><X size={18} /></button>
      </div>

      {/* Existing fields */}
      {columns.length > 0 && (
        <div className="mb-5">
          <div className={cn(SECTION_LABEL, 'mb-2')}>
            Active Fields ({columns.length})
          </div>
          <div className="flex flex-col gap-2">
            {columns.map(col => {
              const typeInfo = TYPE_OPTIONS.find(t => t.value === col.type);
              const Icon = typeInfo?.icon || Type;
              return (
                <div key={col.key} className="flex items-center gap-3 rounded-btn border border-border bg-card px-3 py-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                    <Icon size={15} className="text-muted-foreground" />
                  </div>
                  <div className="min-w-0 flex-1">
                    {editingKey === col.key ? (
                      <input
                        autoFocus
                        value={editLabel}
                        onChange={e => setEditLabel(e.target.value)}
                        onBlur={() => saveEdit(col.key)}
                        onKeyDown={e => { if (e.key === 'Enter') saveEdit(col.key); if (e.key === 'Escape') setEditingKey(null); }}
                        className="w-full rounded-md border-[1.5px] border-primary px-2 py-1 text-[13px] font-semibold outline-none"
                      />
                    ) : (
                      <div onClick={() => startEdit(col)} className="cursor-pointer text-[13.5px] font-semibold text-foreground">{col.label}</div>
                    )}
                    <div className="mt-px text-[11.5px] text-muted-foreground">{typeInfo?.desc}{col.options ? ` (${col.options.length} options)` : ''}</div>
                  </div>
                  <button onClick={() => onRemove(col.key)} className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border-0 bg-red-soft text-red">
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add new field */}
      <div className="border-t border-border pt-4">
        <div className={cn(SECTION_LABEL, 'mb-2.5')}>
          Add New Field
        </div>
        <div className="flex flex-col gap-2.5">
          <div>
            <label className={FIELD_LABEL}>Field Name</label>
            <input value={label} onChange={e => setLabel(e.target.value)} placeholder="e.g. Budget, Client, Sprint" className={selectClasses} onKeyDown={e => { if (e.key === 'Enter') handleAdd(); }} />
          </div>
          <div>
            <label className={cn(FIELD_LABEL, 'mb-1.5')}>Field Type</label>
            <div className="grid grid-cols-2 gap-2">
              {TYPE_OPTIONS.map(opt => {
                const Icon = opt.icon;
                return (
                  <button key={opt.value} onClick={() => setType(opt.value)} className={cn(
                    TYPE_TILE,
                    type === opt.value ? 'border-primary bg-accent' : 'border-border bg-card',
                  )}>
                    <div className="flex items-center gap-2">
                      <Icon size={15} className={type === opt.value ? 'text-primary' : 'text-muted-foreground'} />
                      <div>
                        <div className={cn('text-xs font-semibold', type === opt.value ? 'text-primary' : 'text-foreground')}>{opt.label}</div>
                        <div className="mt-px text-[10.5px] text-muted-foreground">{opt.desc}</div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          {type === 'select' && (
            <div>
              <label className={FIELD_LABEL}>Options (comma-separated)</label>
              <input value={options} onChange={e => setOptions(e.target.value)} placeholder="e.g. Pending, Approved, Rejected" className={selectClasses} />
            </div>
          )}
          <button
            onClick={handleAdd}
            disabled={!label.trim()}
            className={cn(
              'flex w-full cursor-pointer items-center justify-center gap-2 rounded-btn border-0 py-2.5 text-[13px] font-bold text-white transition-colors duration-150',
              label.trim() ? 'bg-primary' : 'bg-border',
              label.trim() ? 'cursor-pointer' : 'cursor-not-allowed',
            )}
          >
            <Plus size={16} /> Add Field
          </button>
        </div>
      </div>
    </>
  );

  if (isMobile) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-card">
        <div className="flex shrink-0 items-center gap-3 border-b border-border bg-card px-4 py-3">
          <button onClick={onClose} className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-btn border-0 bg-transparent p-1.5 text-foreground"><X size={20} /></button>
          <span className="flex-1 text-[15px] font-bold">Custom Fields</span>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          {/* Same content but without the header/close button */}
          {columns.length > 0 && (
            <div className="mb-5">
              <div className={cn(SECTION_LABEL, 'mb-2')}>
                Active Fields ({columns.length})
              </div>
              <div className="flex flex-col gap-2">
                {columns.map(col => {
                  const typeInfo = TYPE_OPTIONS.find(t => t.value === col.type);
                  const Icon = typeInfo?.icon || Type;
                  return (
                    <div key={col.key} className="flex items-center gap-3 rounded-btn border border-border bg-card px-3 py-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <Icon size={15} className="text-muted-foreground" />
                      </div>
                      <div className="min-w-0 flex-1">
                        {editingKey === col.key ? (
                          <input autoFocus value={editLabel} onChange={e => setEditLabel(e.target.value)} onBlur={() => saveEdit(col.key)} onKeyDown={e => { if (e.key === 'Enter') saveEdit(col.key); if (e.key === 'Escape') setEditingKey(null); }} className="w-full rounded-md border-[1.5px] border-primary px-2 py-1 text-[13px] font-semibold outline-none" />
                        ) : (
                          <div onClick={() => startEdit(col)} className="cursor-pointer text-sm font-semibold text-foreground">{col.label}</div>
                        )}
                        <div className="mt-px text-xs text-muted-foreground">{typeInfo?.desc}</div>
                      </div>
                      <button onClick={() => onRemove(col.key)} className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border-0 bg-red-soft text-red">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <div className="border-t border-border pt-4">
            <div className={cn(SECTION_LABEL, 'mb-2.5')}>Add New Field</div>
            <div className="flex flex-col gap-2.5">
              <div>
                <label className={FIELD_LABEL}>Field Name</label>
                <input value={label} onChange={e => setLabel(e.target.value)} placeholder="e.g. Budget, Client" className={selectClasses} onKeyDown={e => { if (e.key === 'Enter') handleAdd(); }} />
              </div>
              <div>
                <label className={cn(FIELD_LABEL, 'mb-1.5')}>Field Type</label>
                <div className="grid grid-cols-2 gap-2">
                  {TYPE_OPTIONS.map(opt => {
                    const Icon = opt.icon;
                    return (
                      <button key={opt.value} onClick={() => setType(opt.value)} className={cn(
                        TYPE_TILE,
                        type === opt.value ? 'border-primary bg-accent' : 'border-border bg-card',
                      )}>
                        <div className="flex items-center gap-2">
                          <Icon size={15} className={type === opt.value ? 'text-primary' : 'text-muted-foreground'} />
                          <div><div className={cn('text-[13px] font-semibold', type === opt.value ? 'text-primary' : 'text-foreground')}>{opt.label}</div><div className="mt-px text-[11px] text-muted-foreground">{opt.desc}</div></div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
              {type === 'select' && (
                <div>
                  <label className={FIELD_LABEL}>Options (comma-separated)</label>
                  <input value={options} onChange={e => setOptions(e.target.value)} placeholder="e.g. Pending, Approved" className={selectClasses} />
                </div>
              )}
              <button onClick={handleAdd} disabled={!label.trim()} className={cn(
                'flex w-full items-center justify-center gap-2 rounded-xl border-0 py-3 text-sm font-bold text-white',
                label.trim() ? 'cursor-pointer bg-primary' : 'cursor-not-allowed bg-border',
              )}><Plus size={17} /> Add Field</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div onClick={onClose} className="absolute inset-0 bg-[rgba(31,33,36,0.5)] backdrop-blur-[4px]" />
      <div className="relative max-h-[85vh] w-[min(460px,92vw)] overflow-y-auto rounded-2xl bg-card p-6 shadow-card-lg">
        {modalContent}
      </div>
    </div>
  );
}
