import type { Metadata } from 'next';
import { FreelancersPage } from '@/features/marketing/FreelancersPage';
import { faqJsonLd, jsonLdScript, pageMetadata } from '@/features/marketing/seo';
import { FREELANCER_FAQS } from '@/features/marketing/landing-content';

export const metadata: Metadata = pageMetadata({
  title: 'Freelance on Swifter Manager — get hired and paid in naira',
  description:
    'Make a professional profile in minutes, get invited to real tasks by teams on Swifter Manager, agree clear contracts and get paid to your Nigerian bank account.',
  path: '/freelancers',
});

export default function Freelancers() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(faqJsonLd(FREELANCER_FAQS))} />
      <FreelancersPage />
    </>
  );
}
