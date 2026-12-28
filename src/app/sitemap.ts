import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/features/marketing/seo';
import { HELP_ARTICLES } from '@/features/help/help-articles';

/**
 * Sitemap for the public pages. Signed-in product routes are intentionally
 * excluded — they are neither crawlable nor indexable.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getSiteUrl();
  const lastModified = new Date();

  return [
    { url: `${siteUrl}/`, lastModified, changeFrequency: 'weekly', priority: 1 },
    { url: `${siteUrl}/features`, lastModified, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${siteUrl}/freelancers`, lastModified, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${siteUrl}/pricing`, lastModified, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${siteUrl}/security`, lastModified, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${siteUrl}/help`, lastModified, changeFrequency: 'monthly', priority: 0.7 },
    ...HELP_ARTICLES.map((article) => ({ url: `${siteUrl}/help/${article.slug}`, lastModified, changeFrequency: 'monthly' as const, priority: 0.5 })),
    { url: `${siteUrl}/contact`, lastModified, changeFrequency: 'yearly', priority: 0.5 },
    { url: `${siteUrl}/legal/terms`, lastModified, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${siteUrl}/legal/privacy`, lastModified, changeFrequency: 'yearly', priority: 0.3 },
  ];
}
