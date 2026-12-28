'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { routes } from '@/shared/navigation/routes';
import { HELP_ARTICLES, HELP_CATEGORIES } from './help-articles';

/** The searchable article list on /help. Search matches titles and summaries. */
export function HelpCentre() {
  const [query, setQuery] = useState('');
  const visible = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return HELP_ARTICLES;
    return HELP_ARTICLES.filter((article) => {
      const text = `${article.title} ${article.summary} ${article.category}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [query]);

  return (
    <div>
      <label className="relative mb-10 block">
        <span className="sr-only">Search help articles</span>
        <Search size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search help, e.g. invite, files, payout"
          className="min-h-12 w-full rounded-xl border border-border bg-card pr-4 pl-11 text-base text-foreground outline-none focus:border-primary"
        />
      </label>

      {visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No articles match that. <Link href={routes.contact()} className="font-semibold text-primary no-underline">Ask us instead</Link>.
        </p>
      ) : (
        HELP_CATEGORIES.map((category) => {
          const articles = visible.filter((article) => article.category === category);
          if (articles.length === 0) return null;
          return (
            <section key={category} className="mb-10">
              <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-ink-faint">{category}</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {articles.map((article) => (
                  <li key={article.slug}>
                    <Link
                      href={routes.helpArticle(article.slug)}
                      className="block h-full rounded-xl border border-border bg-card p-4 no-underline transition-colors hover:border-primary/40"
                    >
                      <span className="block text-[15px] font-semibold text-foreground">{article.title}</span>
                      <span className="mt-1 block text-sm text-muted-foreground">{article.summary}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}
