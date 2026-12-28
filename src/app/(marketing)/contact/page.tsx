import type { Metadata } from 'next';
import Link from 'next/link';
import { Mail } from 'lucide-react';
import { ContactForm } from '@/features/support/ContactForm';
import { pageMetadata } from '@/features/marketing/seo';
import { getPublishedSupportEmail } from '@/server/support/support-contact';
import { routes } from '@/shared/navigation/routes';

export const metadata: Metadata = pageMetadata({
  title: 'Contact us',
  description: 'Questions, problems or ideas? Send the Swifter Manager team a message and we will reply by email.',
  path: '/contact',
});

/** The support address is a platform setting, so this page reads it on each request. */
export const dynamic = 'force-dynamic';

export default async function ContactPage() {
  const supportEmail = await getPublishedSupportEmail();

  return (
    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
      <h1 className="mb-2 text-3xl font-extrabold tracking-tight">Contact us</h1>
      <p className="mb-8 text-muted-foreground">
        Questions, problems or ideas: send us a message and we reply by email. Many answers are already in the{' '}
        <Link href={routes.help()} className="font-semibold text-primary no-underline">help centre</Link>.
      </p>

      {supportEmail && (
        <p className="mb-8 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-4 text-sm">
          <Mail size={18} className="text-primary" aria-hidden="true" />
          <span>You can also email us at</span>
          <a href={`mailto:${supportEmail}`} className="font-semibold text-primary no-underline">{supportEmail}</a>
        </p>
      )}

      <ContactForm />
    </div>
  );
}
