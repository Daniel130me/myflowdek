'use client';

import React, { useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import type { Project, SearchFilters, Tag, MemberInfo } from '@/features/flowdeck/model';
import { SearchFilterPanel } from '../ui/SearchFilterPanel';

export function MobileSearchRow({ project, searchQuery, onChange, filters, onFiltersChange, onClearFilters, activeFilterCount, tags, members }: {
  project: Project | null; searchQuery: string; onChange: (q: string) => void;
  filters: SearchFilters; onFiltersChange: (f: SearchFilters) => void; onClearFilters: () => void;
  activeFilterCount: number; tags: Tag[]; members: MemberInfo[];
}) {
  const [filterOpen, setFilterOpen] = useState(false);
  return (
    <div className="relative z-30 shrink-0 border-b border-border bg-card px-3 py-2">
      <div className="flex min-w-0 items-center gap-2 rounded-btn border border-border bg-muted px-3 py-1">
        <Search size={18} className="shrink-0 text-foreground" strokeWidth={2}/>
        <input
          aria-label={project ? 'Search tasks or people' : 'Search projects'}
          placeholder={project ? 'Search tasks or people…' : 'Search projects…'}
          value={searchQuery}
          onChange={e => onChange(e.target.value)}
          className="min-h-10 min-w-0 flex-1 border-0 bg-transparent text-base text-foreground outline-none"
        />
        {project && <div className="relative shrink-0">
          <button type="button" onClick={()=>setFilterOpen(v=>!v)} aria-label="Task filters" aria-expanded={filterOpen} className="flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg text-foreground hover:bg-card"><SlidersHorizontal size={19}/>{activeFilterCount>0&&<span className="rounded-full bg-primary px-1.5 py-0.5 text-xs font-bold text-primary-foreground">{activeFilterCount}</span>}</button>
          <SearchFilterPanel open={filterOpen} onClose={()=>setFilterOpen(false)} filters={filters} onChange={onFiltersChange} onClear={onClearFilters} activeFilterCount={activeFilterCount} tags={tags} members={members}/>
        </div>}
      </div>
    </div>
  );
}
