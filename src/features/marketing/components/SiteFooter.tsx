import React from 'react';
import Link from 'next/link';
import { FolderSync } from 'lucide-react';
import { BrandMark } from '@/components/brand/BrandMark';
import { routes } from '@/shared/navigation/routes';
import { MARKETING_NAV_LINKS } from '../landing-content';

/**
 * Public site footer: brand note, product links, support links, legal links. A Server
 * Component — it ships no JavaScript to the browser.
 */
export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 sm:grid-cols-2 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <span className="text-base font-bold tracking-[-0.3px]">Swifter Manager</span>
          </div>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Plan, track and deliver projects in one workspace — boards, timelines, budgets, approvals and an AI
            assistant, free for everyone.
          </p>
          <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground">
            <FolderSync size={14} className="text-primary" aria-hidden="true" />
            Your files stay in your own cloud — we keep metadata, not your files.
          </p>
        </div>

        <nav aria-label="Product">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Product</h2>
          <ul className="mt-4 flex flex-col gap-2.5 text-sm">
            {MARKETING_NAV_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-muted-foreground no-underline transition-colors hover:text-foreground">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Support">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Support</h2>
          <ul className="mt-4 flex flex-col gap-2.5 text-sm">
            <li>
              <Link href={routes.help()} className="text-muted-foreground no-underline transition-colors hover:text-foreground">
                Help centre
              </Link>
            </li>
            <li>
              <Link href={routes.contact()} className="text-muted-foreground no-underline transition-colors hover:text-foreground">
                Contact us
              </Link>
            </li>
          </ul>
        </nav>

        <nav aria-label="Account and legal">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Account &amp; legal</h2>
          <ul className="mt-4 flex flex-col gap-2.5 text-sm">
            <li>
              <Link href={routes.signup()} className="text-muted-foreground no-underline transition-colors hover:text-foreground">
                Create a workspace
              </Link>
            </li>
            <li>
              <Link href={routes.signupAsFreelancer()} className="text-muted-foreground no-underline transition-colors hover:text-foreground">
                Join as a freelancer
              </Link>
            </li>
            <li>
              <Link href={routes.login()} className="text-muted-foreground no-underline transition-colors hover:text-foreground">
                Sign in
              </Link>
            </li>
            <li>
              <Link href={routes.terms()} className="text-muted-foreground no-underline transition-colors hover:text-foreground">
                Terms of Service
              </Link>
            </li>
            <li>
              <Link href={routes.privacy()} className="text-muted-foreground no-underline transition-colors hover:text-foreground">
                Privacy Policy
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-ink-faint sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>© {year} Swifter Manager. All rights reserved.</span>
          <span>Free for everyone during launch — no credit card required.</span>
        </div>
      </div>
    </footer>
  );
}
