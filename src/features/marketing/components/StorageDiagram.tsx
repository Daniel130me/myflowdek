import React from 'react';
import { ArrowDown, ArrowUp, Cloud, FileText, Link2, ListTodo, ScanEye } from 'lucide-react';
import { FILE_STORAGE_PROVIDERS } from '../landing-content';

/**
 * The "your files never live with us" diagram for the landing and security
 * pages: the visitor's own cloud on one side, Swifter Manager's metadata on
 * the other, with an explicit "reference, not copy" connector between them.
 *
 * A Server Component — the only motion is a CSS pulse on the connector,
 * which needs no JavaScript.
 */
export function StorageDiagram() {
  return (
    <div aria-hidden="true" className="grid items-stretch gap-4 md:grid-cols-[1fr_auto_1fr]">
      {/* Your cloud */}
      <div className="flex flex-col rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-2">
          <Cloud size={16} className="text-teal" />
          <h3 className="text-sm font-bold">Your cloud storage</h3>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Connected to your workspace</p>
        <ul className="mt-4 flex flex-col gap-2">
          {FILE_STORAGE_PROVIDERS.map((provider) => (
            <li key={provider.name} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2.5">
              <span className="flex items-center gap-2 text-sm font-medium">
                <provider.icon size={15} className="text-teal" />
                {provider.name}
              </span>
              {provider.available ? (
                <span className="rounded-full bg-green-soft px-2 py-0.5 text-[10px] font-semibold text-green">files stay here</span>
              ) : (
                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">coming soon</span>
              )}
            </li>
          ))}
        </ul>
      </div>

      {/* Connector */}
      <div className="flex flex-row items-center justify-center gap-2 py-1 md:w-36 md:flex-col md:gap-1">
        <ArrowUp size={14} className="rotate-90 text-ink-faint md:rotate-0" />
        <div className="relative h-px w-10 bg-border md:h-10 md:w-px">
          <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-primary" />
        </div>
        <span className="order-first inline-flex items-center rounded-full border border-primary/30 bg-accent px-3 py-1 text-[11px] font-semibold text-accent-dark dark:text-[#FE8029] md:order-none">
          metadata only
        </span>
        <div className="relative h-px w-10 bg-border md:h-10 md:w-px">
          <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-teal" />
        </div>
        <ArrowDown size={14} className="-rotate-90 text-ink-faint md:rotate-0" />
      </div>

      {/* Metadata side */}
      <div className="flex flex-col rounded-2xl border border-primary/30 bg-card p-5 shadow-[0_16px_40px_-16px_rgba(194,65,12,0.25)]">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold">Swifter Manager</h3>
          <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold text-accent-dark dark:text-[#FE8029]">what we keep</span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Enough to show files beside the work</p>
        <ul className="mt-4 flex flex-col gap-2 text-sm">
          <li className="flex items-center gap-2.5 rounded-xl border border-border bg-background px-3 py-2.5 text-muted-foreground">
            <FileText size={15} className="text-primary" /> File name and type
          </li>
          <li className="flex items-center gap-2.5 rounded-xl border border-border bg-background px-3 py-2.5 text-muted-foreground">
            <Link2 size={15} className="text-primary" /> A link into your drive
          </li>
          <li className="flex items-center gap-2.5 rounded-xl border border-border bg-background px-3 py-2.5 text-muted-foreground">
            <ListTodo size={15} className="text-primary" /> The task it belongs to
          </li>
          <li className="flex items-center gap-2.5 rounded-xl border border-border bg-background px-3 py-2.5 text-muted-foreground">
            <ScanEye size={15} className="text-primary" /> When it was last touched
          </li>
        </ul>
        <p className="mt-3 border-t border-border pt-3 text-[11px] font-medium text-muted-foreground">
          No file bytes. No hidden copies. Disconnect and we stop seeing them.
        </p>
      </div>
    </div>
  );
}
