import type { Metadata } from 'next';
import { PricingPage } from '@/features/marketing/PricingPage';
import { faqJsonLd, jsonLdScript, pageMetadata } from '@/features/marketing/seo';
import { PRICING_FAQS } from '@/features/marketing/landing-content';

export const metadata: Metadata = pageMetadata({
  title: 'Pricing — free for everyone, no credit card',
  description:
    'Swifter Manager is free for everyone during launch: every feature included, no credit card, no expiring trial, and your files stay in your own cloud.',
  path: '/pricing',
});

export default function Pricing() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(faqJsonLd(PRICING_FAQS))} />
      <PricingPage />
    </>
  );
}
