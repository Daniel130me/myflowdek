import { getSiteUrl } from '@/features/marketing/seo';
import { getPublishedSupportEmail } from '@/server/support/support-contact';
import { routes } from '@/shared/navigation/routes';
import type { LegalContact } from './legal-content';

/** How the legal pages tell people to reach us: the support setting and the contact page. */
export async function legalContact(): Promise<LegalContact> {
  return { email: await getPublishedSupportEmail(), contactPageUrl: `${getSiteUrl()}${routes.contact()}` };
}
