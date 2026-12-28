'use client';

import React, { useState, useRef, useEffect } from 'react';
import { X, Filter } from 'lucide-react';
import { type Tag } from '@/features/core/model';
import { dataColorStyle } from '@/features/core/model/palette';
import { useViewport } from '../../hooks/useViewport';
import { cn } from '@/lib/utils';
import { FilterSheet } from './FilterSheet';

interface TagFilterBarProps {
  tags: Tag[];
  selectedTagIds: Set<string>;
  onToggleTag: (tagId: string) => void;
  onClearAll: () => void;
}

export function TagFilterBar({ tags, selectedTagIds, onToggleTag, onClearAll }: TagFilterBarProps) {
  const { isMobile } = useViewport();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // On phones the full-screen sheet has its own close button, and it is
    // portaled outside `ref`, so an outside-click check would close it on every tap.
    if (!open || isMobile) return;
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open, isMobile]);

  const activeCount = selectedTagIds.size;
  const close = () => setOpen(false);

  // The tag list, shared by the phone sheet and the desktop dropdown.
  const tagList = (
    <>
      {tags.length === 0 && (
        <div className="px-3 py-2.5 text-center text-xs text-muted-foreground">
          No tags in this project
        </div>
      )}
      {tags.map(tag => {
        const active = selectedTagIds.has(tag.id);
        return (
          <button
            key={tag.id}
            onClick={() => onToggleTag(tag.id)}
            className={cn(
              'flex w-full cursor-pointer items-center gap-2 rounded-lg border-0 px-2.5 py-[7px] text-left transition-colors duration-150 max-md:min-h-11 max-md:px-4',
              active ? 'bg-accent' : 'bg-transparent hover:bg-muted',
            )}
          >
            <div className={cn(
              'flex size-3.5 shrink-0 items-center justify-center rounded border-2',
              active ? 'border-primary bg-primary' : 'border-border bg-transparent',
            )}>
              {active && <span className="text-[9px] leading-none text-primary-foreground">&#10003;</span>}
            </div>
            <span style={dataColorStyle(tag.color)} className="size-2.5 shrink-0 rounded-[3px] bg-(--data-color)" />
            <span className={cn('text-xs text-foreground max-md:text-sm', active ? 'font-semibold' : 'font-normal')}>{tag.name}</span>
          </button>
        );
      })}
    </>
  );

  return (
    <div ref={ref} className="relative inline-flex">
      <button
        onClick={() => setOpen(o => !o)}
        className={cn(
          'flex cursor-pointer items-center gap-1.5 rounded-btn border px-3 py-[7px] text-xs font-semibold transition-colors duration-150',
          activeCount > 0 ? 'border-primary bg-accent text-accent-dark' : 'border-border bg-card text-foreground',
        )}
      >
        <Filter size={13} />
        <span>{activeCount > 0 ? `${activeCount} tag${activeCount > 1 ? 's' : ''}` : 'Tags'}</span>
        {activeCount > 0 && (
          <span
            onClick={e => { e.stopPropagation(); onClearAll(); }}
            className="ml-0.5 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground"
          >
            <X size={9} />
          </span>
        )}
      </button>

      {open && isMobile && (
        <FilterSheet
          title="Filter by tag"
          icon={<Filter size={18} className="text-foreground" />}
          activeCount={activeCount}
          onClose={close}
          onClear={onClearAll}
        >
          <div className="p-2">{tagList}</div>
        </FilterSheet>
      )}
      {open && !isMobile && (
        <div className="absolute top-full right-0 z-30 mt-1 origin-top-right animate-motion-pop-in max-h-[50dvh] min-h-0 min-w-[200px] overflow-y-auto rounded-xl border border-border bg-card p-2 shadow-card-lg">
          {tagList}
          {tags.length > 1 && (
            <div className="mt-1 border-t border-border pt-1">
              <button
                onClick={onClearAll}
                className="w-full cursor-pointer rounded-lg border-0 bg-transparent px-2.5 py-[7px] text-left text-xs text-muted-foreground hover:bg-muted"
              >Clear all filters</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
