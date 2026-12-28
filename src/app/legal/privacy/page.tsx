import type { Metadata } from 'next';
import React from 'react';
import { LegalDocument } from '../legal-document';
import { privacyDoc } from '../legal-content';
import { legalContact } from '../legal-contact';

/** The contact details are a platform setting, so the page reads them on each request. */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Privacy Policy — Swifter Manager',
  description:
    'How Swifter Manager collects, uses, shares, and protects personal data, and the choices available to our users.',
  robots: { index: true, follow: true },
};

/** Public, session-free Privacy Policy page linked from the auth layouts. */
export default async function PrivacyPolicyPage() {
  return <LegalDocument doc={privacyDoc(await legalContact())} />;
}
