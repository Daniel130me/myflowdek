import React from 'react';
import Link from 'next/link';
import { Layers } from 'lucide-react';
import { routes } from '@/shared/navigation/routes';
import { LEGAL_LAST_UPDATED, type LegalDocumentData } from './legal-content';

/**
 * Shared presentation for the public legal documents (/legal/terms,
 * /legal/privacy).
 *
 * Intentionally a Server Component: the documents are static content, so
 * nothing here ships JavaScript to the browser. The visual language mirrors
 * the auth pages (dark navy branding + white document) so the pages feel
 * part of the product when opened from the login/signup footer.
 */

function formatDate(iso: string): string {
  // `en-GB` renders the unambiguous day-month-year form used elsewhere in
  // the legal copy ("9 September 2026").
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function LegalDocument({ doc }: { doc: LegalDocumentData }) {
  return (
    <div className="min-h-dvh bg-card text-foreground">
      {/* Branding header — same dark chrome as the auth layouts */}
      <header className="flex flex-wrap items-center justify-between gap-3 bg-linear-to-br from-[#1F2124] to-[#2D2F33] px-6 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-[30px] w-[30px] items-center justify-center rounded-lg bg-accent-bright">
            <Layers size={16} color="#FFFFFF" />
          </div>
          <span className="text-[17px] font-bold text-white">Swifter Manager</span>
        </div>
        <Link
          href={routes.login()}
          className="rounded-lg border border-white/15 bg-white/10 px-3.5 py-1.5 text-[13px] text-white no-underline"
        >
          Back to sign in
        </Link>
      </header>

      {/* Document body */}
      <main className="mx-auto max-w-[760px] px-6 pt-10 pb-14">
        <h1 className="mb-2 text-[30px] font-extrabold text-foreground">{doc.title}</h1>
        <p className="mb-7 text-[13px] text-muted-foreground">
          Last updated: {formatDate(LEGAL_LAST_UPDATED)}
        </p>
        {/* COLORS.navySoft (#3A3C41) has no text token — kept as arbitrary value. */}
        <p className="mt-0 text-[15px] leading-[1.7] text-[#3A3C41]">{doc.intro}</p>

        {doc.sections.map((section) => (
          <section key={section.heading} className="mt-8">
            <h2 className="mb-2.5 text-lg font-bold text-foreground">{section.heading}</h2>
            {section.paragraphs.map((paragraph, i) => (
              <p key={i} className="mb-3 text-[15px] leading-[1.7] text-muted-foreground">
                {paragraph}
              </p>
            ))}
          </section>
        ))}

        {/* Cross-links so readers can move between the two documents */}
        <footer className="mt-12 flex flex-wrap gap-5 border-t border-border pt-5 text-[13px]">
          <Link href={routes.terms()} className="font-semibold text-primary no-underline">
            Terms of Service
          </Link>
          <Link href={routes.privacy()} className="font-semibold text-primary no-underline">
            Privacy Policy
          </Link>
          <Link href={routes.contact()} className="font-semibold text-primary no-underline">
            Contact us
          </Link>
          <Link href={routes.login()} className="text-muted-foreground no-underline">
            Back to Swifter Manager
          </Link>
        </footer>
      </main>
    </div>
  );
}
