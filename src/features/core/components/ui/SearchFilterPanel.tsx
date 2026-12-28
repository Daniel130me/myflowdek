'use client';

import React, { useState } from 'react';
import { X, SlidersHorizontal, CalendarDays, Bookmark, BookmarkCheck, Trash2 } from 'lucide-react';
import { STATUS_META, STATUS_ORDER, PRIORITY_META, type SearchFilters, type SavedFilter, type Tag, type MemberInfo, EMPTY_FILTERS } from '@/features/core/model';
import { Avatar } from './Avatar';
import { TagPill } from './TagPill';
import { dataColorStyle } from '@/features/core/model/palette';
import { cn } from '@/lib/utils';
import { useViewport } from '../../hooks/useViewport';
import { FilterSheet } from './FilterSheet';

/* Shared panel idioms (each used by several sections below). */
const PANEL_CLASSES =
  'absolute top-full right-0 z-30 mt-2 w-[min(380px,calc(100vw-48px))] max-h-[calc(100dvh-110px)] ' +
  'origin-top-right animate-motion-pop-in overflow-y-auto rounded-2xl border border-border bg-card shadow-card-lg';
const SECTION_CLASSES = 'border-b border-line-soft px-4 py-3.5';
const LABEL_CLASSES = 'mb-2 text-[11px] font-bold tracking-[0.5px] text-muted-foreground uppercase';
const PILL_CLASSES =
  'inline-flex cursor-pointer items-center gap-[5px] rounded-lg border-[1.5px] px-2.5 py-[5px] min-h-10 text-xs transition-colors duration-150';
const PILL_IDLE = 'border-border bg-card text-foreground';
const PILL_ACTIVE = 'border-primary bg-accent font-semibold text-accent-dark';

/* Dot colors — the fg tokens behind the STATUS_PILL_CLASSES pair and the
 * PRIORITY_TEXT_CLASSES colors (the old inline `meta.color` values). */
const STATUS_DOT_CLASSES: Record<string, string> = {
  backlog: 'bg-status-backlog-fg',
  in_progress: 'bg-status-progress-fg',
  review: 'bg-status-review-fg',
  done: 'bg-status-done-fg',
};
const PRIORITY_DOT_CLASSES: Record<string, string> = {
  low: 'bg-muted-foreground',
  medium: 'bg-teal',
  high: 'bg-amber',
  urgent: 'bg-red',
};

interface SearchFilterPanelProps {
  open: boolean;
  onClose: () => void;
  filters: SearchFilters;
  onChange: (filters: SearchFilters) => void;
  onClear: () => void;
  activeFilterCount: number;
  tags: Tag[];
  /** Real project members (sourced from `useProjectMembers`). When
   *  omitted the assignee section is hidden — we never fall back to the
   *  mock TEAM since filters must apply to real assignee ids. */
  members?: MemberInfo[];
  savedFilters?: SavedFilter[];
  onSaveFilter?: (name: string, filters: SearchFilters) => void;
  onDeleteSavedFilter?: (id: string) => void;
  onApplySavedFilter?: (id: string) => void;
}

export function SearchFilterPanel({ open, onClose, filters, onChange, onClear, activeFilterCount, tags, members = [], savedFilters, onSaveFilter, onDeleteSavedFilter, onApplySavedFilter }: SearchFilterPanelProps) {
  const [showSaveInput, setShowSaveInput] = useState(false);
  const [saveName, setSaveName] = useState('');
  const { isMobile } = useViewport();

  if (!open) return null;

  function toggleArray(arr: string[], val: string): string[] {
    return arr.includes(val) ? arr.filter(v => v !== val) : [...arr, val];
  }

  function set<K extends keyof SearchFilters>(key: K, val: SearchFilters[K]) {
    onChange({ ...filters, [key]: val });
  }

  // Everything below the header, shared by the phone sheet and the desktop dropdown.
  const sections = (
    <>
      {/* Saved Filters */}
      {savedFilters !== undefined && (
        <div className={SECTION_CLASSES}>
          <div className={LABEL_CLASSES}>Saved Filters</div>
          {savedFilters.length === 0 ? (
            <div className="text-xs text-muted-foreground">No saved filters</div>
          ) : (
            <div className="flex flex-col gap-0.5">
              {savedFilters.map(sf => (
                <div
                  key={sf.id}
                  className="flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 hover:bg-muted"
                >
                  <span
                    onClick={() => { onApplySavedFilter?.(sf.id); onClose(); }}
                    className="text-[13px] font-semibold text-foreground"
                  >
                    {sf.name}
                  </span>
                  {onDeleteSavedFilter && (
                    <button
                      onClick={e => { e.stopPropagation(); onDeleteSavedFilter(sf.id); }}
                      className="flex cursor-pointer rounded border-0 bg-none p-0.5 text-muted-foreground transition-colors duration-150 hover:text-red"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Status */}
      <div className={SECTION_CLASSES}>
        <div className={LABEL_CLASSES}>Status</div>
        <div className="flex flex-wrap gap-1.5">
          {STATUS_ORDER.map(s => {
            const meta = STATUS_META[s];
            const active = filters.statuses.includes(s);
            return (
              <button key={s} onClick={() => set('statuses', toggleArray(filters.statuses, s))} className={cn(PILL_CLASSES, active ? PILL_ACTIVE : PILL_IDLE)}>
                <span className={cn('size-[7px] shrink-0 rounded-full', STATUS_DOT_CLASSES[s])} />
                {meta.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Priority */}
      <div className={SECTION_CLASSES}>
        <div className={LABEL_CLASSES}>Priority</div>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(PRIORITY_META).map(([k, v]) => {
            const active = filters.priorities.includes(k);
            return (
              <button key={k} onClick={() => set('priorities', toggleArray(filters.priorities, k))} className={cn(PILL_CLASSES, active ? PILL_ACTIVE : PILL_IDLE)}>
                <span className={cn('size-[7px] shrink-0 rotate-45 rounded-sm', PRIORITY_DOT_CLASSES[k])} />
                {v.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Assignee */}
      {members.length > 0 && (
        <div className={SECTION_CLASSES}>
          <div className={LABEL_CLASSES}>Assignee</div>
          <div className="flex flex-wrap gap-1.5">
            {members.map(m => {
              const active = filters.assignees.includes(m.id);
              return (
                <button key={m.id} onClick={() => set('assignees', toggleArray(filters.assignees, m.id))} className={cn(PILL_CLASSES, active ? PILL_ACTIVE : PILL_IDLE)}>
                  <Avatar id={m.id} size={16} />
                  {m.name.split(' ')[0]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Tags */}
      {tags.length > 0 && (
        <div className={SECTION_CLASSES}>
          <div className={LABEL_CLASSES}>Tags</div>
          <div className="flex flex-wrap gap-1.5">
            {tags.map(tag => {
              const active = filters.tags.includes(tag.id);
              return (
                <button key={tag.id} onClick={() => set('tags', toggleArray(filters.tags, tag.id))} className={cn(PILL_CLASSES, active ? PILL_ACTIVE : PILL_IDLE)}>
                  <span style={dataColorStyle(tag.color)} className="size-2 shrink-0 rounded-[3px] bg-(--data-color)" />
                  {tag.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Date Range */}
      <div className={SECTION_CLASSES}>
        <div className={cn(LABEL_CLASSES, 'mb-2 flex items-center gap-[5px]')}><CalendarDays size={11} /> Due Date Range</div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground">After</span>
            <input type="date" value={filters.dueAfter || ''} onChange={e => set('dueAfter', e.target.value || null)} className="rounded-lg border-[1.5px] border-border px-2 py-[5px] min-w-0 max-w-full text-xs text-foreground outline-none max-md:text-base" />
          </div>
          <span className="text-xs text-ink-faint">–</span>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground">Before</span>
            <input type="date" value={filters.dueBefore || ''} onChange={e => set('dueBefore', e.target.value || null)} className="rounded-lg border-[1.5px] border-border px-2 py-[5px] text-xs text-foreground outline-none max-md:text-base" />
          </div>
        </div>
      </div>

      {/* Save Filter Button */}
      {onSaveFilter && !showSaveInput && (
        <div className="px-4 pt-2.5 pb-3.5">
          <button
            onClick={() => setShowSaveInput(true)}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-btn border-0 bg-accent py-2.5 text-xs font-bold text-accent-dark"
          >
            <Bookmark size={14} />
            Save current filter
          </button>
        </div>
      )}

      {/* Save Filter Input */}
      {onSaveFilter && showSaveInput && (
        <div className="flex flex-col gap-2 px-4 pt-2.5 pb-3.5">
          <input
            autoFocus
            value={saveName}
            onChange={e => setSaveName(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && saveName.trim()) {
                onSaveFilter(saveName.trim(), filters);
                setSaveName('');
                setShowSaveInput(false);
              }
              if (e.key === 'Escape') {
                setSaveName('');
                setShowSaveInput(false);
              }
            }}
            placeholder="Filter name…"
            className="rounded-btn border-[1.5px] border-primary px-3 py-2 text-xs text-foreground outline-none max-md:text-base"
          />
          <div className="flex gap-2">
            <button
              onClick={() => {
                if (saveName.trim()) {
                  onSaveFilter(saveName.trim(), filters);
                  setSaveName('');
                  setShowSaveInput(false);
                }
              }}
              className="flex-1 cursor-pointer rounded-btn border-0 bg-primary py-[7px] text-xs font-semibold text-primary-foreground"
            >Save</button>
            <button
              onClick={() => { setSaveName(''); setShowSaveInput(false); }}
              className="flex-1 cursor-pointer rounded-btn border-[1.5px] border-border bg-card py-[7px] text-xs font-semibold text-muted-foreground"
            >Cancel</button>
          </div>
        </div>
      )}
    </>
  );

  if (isMobile) {
    return (
      <FilterSheet
        title="Filters"
        icon={<SlidersHorizontal size={18} className="text-foreground" />}
        activeCount={activeFilterCount}
        onClose={onClose}
        onClear={onClear}
      >
        {sections}
      </FilterSheet>
    );
  }

  return (
    <>
      <div onClick={onClose} aria-label="Close filters" className="fixed inset-0 z-[29]" />
      <div className={PANEL_CLASSES}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal size={15} className="text-foreground" />
            <span className="text-sm font-bold text-foreground">Filters</span>
            {activeFilterCount > 0 && (
              <span className="min-w-[18px] rounded-full bg-primary px-[7px] py-px text-center text-[11px] font-bold text-primary-foreground">{activeFilterCount}</span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {activeFilterCount > 0 && (
              <button onClick={onClear} className="cursor-pointer border-0 bg-none p-0 text-xs font-semibold text-primary">Clear all</button>
            )}
            <button onClick={onClose} className="flex cursor-pointer items-center rounded-lg border-0 bg-none p-2.5 text-foreground"><X size={16} /></button>
          </div>
        </div>

        {sections}
      </div>
    </>
  );
}
