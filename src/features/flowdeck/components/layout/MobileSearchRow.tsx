'use client';

import React from 'react';
import { Search } from 'lucide-react';
import type { Project } from '@/features/flowdeck/model';

export function MobileSearchRow({ project, searchQuery, onChange }: {
  project: Project | null; searchQuery: string; onChange: (q: string) => void;
}) {
  return (
    <div className="border-b border-border bg-card px-3 py-2">
      <div className="flex items-center gap-2 rounded-btn border border-border bg-muted px-3 py-2">
        <Search size={15} className="text-ink-faint" strokeWidth={1.8} />
        <input
          placeholder={project ? 'Search tasks or people\u2026' : 'Search projects\u2026'}
          value={searchQuery}
          onChange={e => onChange(e.target.value)}
          className="w-full border-0 bg-transparent text-sm text-foreground outline-none"
        />
      </div>
    </div>
  );
}
