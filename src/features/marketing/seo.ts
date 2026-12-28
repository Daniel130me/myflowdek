import type { Metadata } from 'next';

/**
 * SEO plumbing for the public marketing pages.
 *
 * `getSiteUrl()` resolves the canonical origin from the deployment's own
 * environment (APP_BASE_URL is required in production per DEPLOY.md), so
 * canonical URLs, og:url, sitemap and OG image references all point at the
 * real domain once it is set — no code change needed at launch.
 *
 * Social previews (WhatsApp, LinkedIn, X, Facebook, Telegram) read the
 * Open Graph / Twitter tags emitted here. WhatsApp in particular needs an
 * absolute og:image URL, explicit image dimensions and a cached-fast file;
 * `public/og-image.jpg` is a pre-rendered 1200x630 image kept far under the
 * ~300KB size some scrapers still enforce. Its logo is redrawn from the
 * shared mark by scripts/generate-brand-assets.mjs.
 */

export const SITE_NAME = 'Swifter Manager';

/** One-line description reused across metadata so pages never drift apart. */
export const SITE_TAGLINE = 'Plan, track and deliver projects in one workspace.';

export const SITE_DESCRIPTION =
  'Swifter Manager brings boards, timelines, sheets, calendars, budgets, approvals, automations and an AI assistant into one workspace — and your files always stay in your own cloud. Free for everyone, no credit card required.';

/**
 * Bump OG_IMAGE_VERSION whenever og-image.jpg changes: link previews are
 * cached by address, so a new query string makes WhatsApp and others fetch
 * the new picture instead of showing the old logo.
 */
const OG_IMAGE_VERSION = 2;
export const OG_IMAGE_PATH = `/og-image.jpg?v=${OG_IMAGE_VERSION}`;
export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;
export const OG_IMAGE_ALT = 'Swifter Manager — the project workspace where plans, tasks, budgets and files come together';

/** The canonical public origin for this deployment. */
export function getSiteUrl(): string {
  return (
    process.env.APP_BASE_URL ??
    process.env.NEXTAUTH_URL ??
    'https://swiftermanager.com'
  ).replace(/\/$/, '');
}

interface PageSeoInput {
  /** Page title without the site suffix — the template appends " · Swifter Manager". */
  title: string;
  description: string;
  /** Absolute path of the page, e.g. "/pricing". */
  path: string;
}

/**
 * Metadata for one marketing page: title template, canonical URL and the
 * full Open Graph / Twitter card block so links shared on WhatsApp,
 * LinkedIn, X or Facebook unfurl with the brand image.
 */
export function pageMetadata({ title, description, path }: PageSeoInput): Metadata {
  const ogImage = {
    url: OG_IMAGE_PATH,
    width: OG_IMAGE_WIDTH,
    height: OG_IMAGE_HEIGHT,
    alt: OG_IMAGE_ALT,
  };

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: `${title} · ${SITE_NAME}`,
      description,
      url: path,
      siteName: SITE_NAME,
      type: 'website',
      locale: 'en_US',
      images: [ogImage],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} · ${SITE_NAME}`,
      description,
      images: [OG_IMAGE_PATH],
    },
  };
}

/** Serialises a JSON-LD object into the exact props Next's <script> tag needs. */
export function jsonLdScript(data: Record<string, unknown>): { __html: string } {
  return { __html: JSON.stringify(data) };
}

/**
 * The SoftwareApplication + Organization graph for the landing page. The
 * offer price is "0": the product is free for everyone during launch, and
 * search engines reward an explicit, structured price.
 */
export function landingJsonLd(): Record<string, unknown> {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${siteUrl}/#organization`,
        name: SITE_NAME,
        url: siteUrl,
        // Search engines want a raster logo of at least 112px, not an SVG.
        logo: `${siteUrl}/icons/icon-512.png`,
      },
      {
        '@type': 'WebSite',
        '@id': `${siteUrl}/#website`,
        name: SITE_NAME,
        url: siteUrl,
        publisher: { '@id': `${siteUrl}/#organization` },
      },
      {
        '@type': 'SoftwareApplication',
        name: SITE_NAME,
        url: siteUrl,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        description: SITE_DESCRIPTION,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
          availability: 'https://schema.org/InStock',
          description: 'Free for everyone during launch — no credit card required.',
        },
      },
    ],
  };
}

/** FAQPage graph for pages that render an accordion of questions. */
export function faqJsonLd(faqs: ReadonlyArray<{ question: string; answer: string }>): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer },
    })),
  };
}
