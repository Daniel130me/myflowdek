import { db } from '@/server/db/client';
import { platformSettings } from '@/server/settings/platform-settings';

/**
 * Who hears from people and from the app.
 *
 * The support address is a platform setting (admin page first, then
 * SUPPORT_EMAIL on the server). When none is set, alerts and messages still
 * reach someone: every active super admin.
 */

/** The published support address, or null when none is set. */
export async function getSupportEmail(): Promise<string | null> {
  return (await platformSettings.resolve()).supportEmail;
}

/**
 * The support address for public pages (contact, legal). Never throws: if
 * the settings can't be read, the page still renders and points people to
 * the contact form.
 */
export async function getPublishedSupportEmail(): Promise<string | null> {
  try {
    return await getSupportEmail();
  } catch (error) {
    console.error('[support] could not read the support address:', error instanceof Error ? error.message : error);
    return null;
  }
}

/** Addresses that receive contact messages, feedback and error alerts. */
export async function getSupportRecipients(): Promise<string[]> {
  const supportEmail = await getSupportEmail();
  if (supportEmail) return [supportEmail];

  const admins = await db.user.findMany({
    where: { platformRole: 'SUPER_ADMIN', status: 'ACTIVE', deletedAt: null },
    select: { email: true },
  });
  return admins.map((admin) => admin.email);
}
