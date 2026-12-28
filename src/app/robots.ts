import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/features/marketing/seo';

/**
 * robots.txt: the marketing site is fully crawlable; the authenticated app
 * and its API are closed to crawlers. Social scrapers (WhatsApp, Twitter,
 * Facebook, LinkedIn) need the same open access to fetch link previews.
 */
export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/projects', '/my-tasks', '/inbox', '/goals', '/automations', '/forms', '/approvals', '/budgets', '/timesheets', '/ai', '/settings', '/admin', '/talent', '/onboarding', '/login', '/forgot-password', '/reset-password', '/confirm-email', '/unsubscribe', '/offline', '/act/', '/check-in/', '/today'],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
