import type { Metadata } from 'next';
import React from 'react';
import { LegalDocument } from '../legal-document';
import { termsDoc } from '../legal-content';
import { legalContact } from '../legal-contact';

/** The contact details are a platform setting, so the page reads them on each request. */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Terms of Service — Swifter Manager',
  description:
    'The Terms of Service that govern the use of Swifter Manager, the workflow and project management application.',
  robots: { index: true, follow: true },
};

/** Public, session-free Terms of Service page linked from the auth layouts. */
export default async function TermsOfServicePage() {
  return <LegalDocument doc={termsDoc(await legalContact())} />;
}
