'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { Lightbulb, X } from 'lucide-react';
import { PAGE_GUIDES, pageGuideKey } from '@/features/core/guides/page-guides';

/** localStorage key holding the guides a person has hidden. */
export const HIDDEN_GUIDES_STORAGE_KEY = 'swifter-manager:hidden-page-guides:v1';
/** Fired on window when the hidden list changes (e.g. "show guides again"). */
export const HIDDEN_GUIDES_EVENT = 'swifter-manager:page-guides-changed';

function readHiddenGuides(): Set<string> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(HIDDEN_GUIDES_STORAGE_KEY) ?? '[]');
    return new Set(Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []);
  } catch {
    return new Set();
  }
}

function writeHiddenGuides(hidden: Set<string>): void {
  try {
    localStorage.setItem(HIDDEN_GUIDES_STORAGE_KEY, JSON.stringify([...hidden]));
  } catch { /* storage full or blocked: hiding just won't persist */ }
  window.dispatchEvent(new Event(HIDDEN_GUIDES_EVENT));
}

/** Bring back every guide the person has hidden. */
export function showAllPageGuides(): void {
  writeHiddenGuides(new Set());
}

/**
 * Collapsible "how this page works" guide at the top of each page.
 *
 * Collapsed, it shows the page's purpose in one line; opened, two or three
 * first steps. People can hide it per page; Settings can bring guides back.
 * Rendered only after mount, because the hidden list lives in the browser.
 */
export function PageExample() {
  const key = pageGuideKey(usePathname());
  const [hidden, setHidden] = React.useState<Set<string> | null>(null);

  React.useEffect(() => {
    const refresh = () => setHidden(readHiddenGuides());
    refresh();
    window.addEventListener(HIDDEN_GUIDES_EVENT, refresh);
    return () => window.removeEventListener(HIDDEN_GUIDES_EVENT, refresh);
  }, []);

  const guide = key ? PAGE_GUIDES[key] : undefined;
  if (!key || !guide || !hidden || hidden.has(key)) return null;

  const hide = () => writeHiddenGuides(new Set(hidden).add(key));

  return (
    <details key={key} className="group mb-3 w-full shrink-0 rounded-xl border border-border bg-card text-card-foreground">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm">
        <Lightbulb size={16} className="shrink-0 text-primary" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="font-semibold">{guide.title}:</span>{' '}
          <span className="text-muted-foreground">{guide.purpose}</span>
        </span>
        <span className="shrink-0 text-xs font-semibold text-primary group-open:hidden">How it works</span>
        <button
          type="button"
          onClick={(event) => { event.preventDefault(); hide(); }}
          aria-label={`Hide the ${guide.title} guide`}
          title="Hide this guide"
          className="flex min-h-8 min-w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </summary>
      <ol className="list-decimal border-t border-border py-3 pl-9 pr-3 text-sm text-foreground marker:text-muted-foreground">
        {guide.steps.map((step) => <li key={step} className="py-0.5">{step}</li>)}
      </ol>
    </details>
  );
}
