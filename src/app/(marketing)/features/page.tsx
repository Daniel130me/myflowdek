import type { Metadata } from 'next';
import { FeaturesPage } from '@/features/marketing/FeaturesPage';
import { pageMetadata } from '@/features/marketing/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Features — every tool your projects need',
  description:
    'Boards, timelines with dependencies, sheets, calendars, RAID logs, goals, budgets, timesheets, forms, approvals, automations, documents, an AI assistant and a talent network — all in one workspace.',
  path: '/features',
});

export default function Features() {
  return <FeaturesPage />;
}
