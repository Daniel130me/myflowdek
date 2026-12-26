'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search as SearchIcon, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Modal } from './Modal';
import { routes } from '@/shared/navigation/routes';
import { dataColorStyle } from '@/features/core/model/palette';

interface SearchResult {
  projects: Array<{ id: string; name: string; color: string }>;
  tasks: Array<{ id: string; name: string; status: string; projectId: string; projectName: string }>;
  comments: Array<{ id: string; text: string; taskId: string; taskName: string }>;
  people: Array<{ id: string; name: string | null; email: string; avatarColor: string | null }>;
  files: Array<{ id: string; name: string; size: number; projectId: string }>;
}

const EMPTY_NOTE = 'p-6 text-center text-[13px] text-muted-foreground';

/**
 * Global search component — overlays the page when the command palette's
 * "Search comments, people and files" entry asks for it. Calls GET /api/search?q=... and shows
 * categorized results (projects, tasks, comments, people, files).
 *
 * Clicking a result navigates to the relevant page.
 */
export function GlobalSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  // Search failures used to be swallowed, leaving results=null — the panel
  // then showed a confident "No results found" for what was actually a
  // failed request (audit Table 5.1). Track it so the UI can differentiate.
  const [failed, setFailed] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus input when opened.
  useEffect(() => {
    if (open) {
      setQuery('');
      setResults(null);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  // Debounced search.
  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setResults(null);
      setFailed(false);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`);
        if (!res.ok) throw new Error('search failed');
        setResults(await res.json());
        setFailed(false);
      } catch {
        // Keep the previous results hidden and surface the failure instead
        // of rendering a meaningless-looking empty state.
        setResults(null);
        setFailed(true);
      }
      finally { setLoading(false); }
    }, 300);
    return () => clearTimeout(timer);
  }, [query, open, retryTick]);

  // Escape-to-close is handled by the Radix Dialog inside Modal; the old
  // document-level listener fought other overlays for the key.
  if (!open) return null;

  const hasResults = results && (
    results.projects.length > 0 || results.tasks.length > 0 ||
    results.comments.length > 0 || results.people.length > 0 || results.files.length > 0
  );

  return (
    <Modal open onClose={onClose} label="Global search" variant="search" zIndex={999}>
        {/* Search input */}
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3.5">
          <SearchIcon size={18} className="text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search projects, tasks, people, files…"
            className="flex-1 border-0 bg-transparent text-[15px] text-foreground outline-none"
          />
          <button onClick={onClose} aria-label="Close search" className="cursor-pointer border-0 bg-transparent p-1">
            <X size={16} className="text-muted-foreground" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[60vh] overflow-y-auto">
          {loading && (
            <div className={EMPTY_NOTE}>Searching…</div>
          )}
          {!loading && failed && query.trim().length >= 2 && (
            <div className={EMPTY_NOTE}>
              <div className="mb-2">Search failed. Check your connection and try again.</div>
              <button
                onClick={() => setRetryTick(t => t + 1)}
                className="cursor-pointer rounded-lg border border-border bg-muted px-3.5 py-1.5 text-xs font-semibold text-foreground"
              >
                Retry
              </button>
            </div>
          )}
          {!loading && !failed && !hasResults && query.trim().length >= 2 && (
            <div className={EMPTY_NOTE}>
              No results found for "{query}"
            </div>
          )}
          {!loading && query.trim().length < 2 && (
            <div className={EMPTY_NOTE}>
              Type at least 2 characters to search
            </div>
          )}
          {!loading && hasResults && (
            <>
              {results!.projects.length > 0 && (
                <SearchSection title="Projects">
                  {results!.projects.map(p => (
                    <SearchItem key={p.id} onClick={() => { router.push(routes.projectOverview(p.id)); onClose(); }}>
                      <span style={dataColorStyle(p.color)} className="size-2 shrink-0 rounded-[3px] bg-(--data-color)" />
                      {p.name}
                    </SearchItem>
                  ))}
                </SearchSection>
              )}
              {results!.tasks.length > 0 && (
                <SearchSection title="Tasks">
                  {results!.tasks.map(t => (
                    <SearchItem key={t.id} onClick={() => { router.push(routes.task(t.projectId, t.id)); onClose(); }}>
                      <span className="mr-1.5 text-[11px] text-muted-foreground">{t.projectName}</span>
                      {t.name}
                    </SearchItem>
                  ))}
                </SearchSection>
              )}
              {results!.people.length > 0 && (
                <SearchSection title="People">
                  {results!.people.map(p => (
                    <SearchItem key={p.id} onClick={onClose}>
                      {/* NOTE: no rounding — the original `borderRadius: '50'` was an
                          invalid CSS value, so the avatar rendered square. Reproduced. */}
                      <span
                        style={dataColorStyle(p.avatarColor ?? '#C2410C')}
                        className="mr-2 inline-flex size-6 shrink-0 items-center justify-center bg-(--data-color,#C2410C) text-[10px] font-semibold text-white"
                      >{p.name?.[0]?.toUpperCase() ?? '?'}</span>
                      {p.name} <span className="text-xs text-muted-foreground">{p.email}</span>
                    </SearchItem>
                  ))}
                </SearchSection>
              )}
              {results!.files.length > 0 && (
                <SearchSection title="Files">
                  {results!.files.map(f => (
                    <SearchItem key={f.id} onClick={() => { router.push(routes.file(f.projectId, f.id)); onClose(); }}>
                      {f.name} <span className="text-xs text-muted-foreground">({(f.size / 1024).toFixed(0)} KB)</span>
                    </SearchItem>
                  ))}
                </SearchSection>
              )}
            </>
          )}
        </div>
    </Modal>
  );
}

function SearchSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="px-4 pt-2 pb-1 text-[11px] font-bold tracking-[0.5px] text-muted-foreground uppercase">{title}</div>
      {children}
    </div>
  );
}

function SearchItem({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <div
      onClick={onClick}
      className="flex cursor-pointer items-center px-4 py-2 text-[13px] text-foreground transition-colors duration-150 hover:bg-muted"
    >
      {children}
    </div>
  );
}
