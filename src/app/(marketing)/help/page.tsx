import type { Metadata } from 'next';
import Link from 'next/link';
import { HelpCentre } from '@/features/help/HelpCentre';
import { pageMetadata } from '@/features/marketing/seo';
import { routes } from '@/shared/navigation/routes';

export const metadata: Metadata = pageMetadata({
  title: 'Help centre',
  description: 'Guides for getting started, working with your team, hiring or working as a freelancer, and your account.',
  path: '/help',
});

/** Public help centre: searchable articles, with a way to reach a person. */
export default function HelpPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
      <h1 className="mb-2 text-3xl font-extrabold tracking-tight">Help centre</h1>
      <p className="mb-8 text-muted-foreground">
        Short guides to Swifter Manager. Can&apos;t find what you need?{' '}
        <Link href={routes.contact()} className="font-semibold text-primary no-underline">Contact us</Link>.
      </p>
      <HelpCentre />
    </div>
  );
}
