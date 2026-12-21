import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { routes } from '@/shared/navigation/routes';
import { LandingPage } from '@/features/marketing/LandingPage';
import { landingJsonLd, faqJsonLd, jsonLdScript } from '@/features/marketing/seo';
import { LANDING_FAQS } from '@/features/marketing/landing-content';

/**
 * `/`: the public landing page for visitors, the app for signed-in people.
 *
 * The check runs on the server, so signed-in people are redirected before
 * any HTML is sent (no landing-page flash), and visitors get a fully
 * rendered page that search engines can read. Structured data (Organization,
 * WebSite, SoftwareApplication with a $0 offer, FAQPage) is emitted here so
 * search engines see the same answers the page shows.
 */
export default async function MarketingRootPage() {
  let destination: string | null = null;
  try {
    const session = await getServerSession(authOptions);
    if (session?.user?.id) {
      destination = session.user.onboardedAt ? routes.projects() : routes.onboarding();
    }
  } catch {
    // An unreadable or expired session cookie is treated as signed out: the
    // visitor sees the landing page and can sign in again from there.
  }

  // redirect() works by throwing, so it must stay outside the try/catch.
  if (destination) redirect(destination);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(landingJsonLd())} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(faqJsonLd(LANDING_FAQS))} />
      <LandingPage />
    </>
  );
}
