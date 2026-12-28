import type { MetadataRoute } from 'next';
import { SITE_DESCRIPTION, SITE_NAME } from '@/features/marketing/seo';
import { routes } from '@/shared/navigation/routes';
import { APP_BACKGROUND_COLOR, APP_THEME_COLOR } from '@/shared/pwa/pwa-constants';

/**
 * Web app manifest (/manifest.webmanifest): what makes Swifter Manager
 * installable on phones and computers, and how it looks once installed.
 * Icons are made by scripts/generate-brand-assets.mjs.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: SITE_NAME,
    short_name: 'Swifter',
    description: SITE_DESCRIPTION,
    // The "needs you" page: signed-out visitors are sent to sign in, then back here.
    start_url: routes.today(),
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    theme_color: APP_THEME_COLOR,
    background_color: APP_BACKGROUND_COLOR,
    categories: ['productivity', 'business'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    // Long-press the home-screen icon for these.
    shortcuts: [
      { name: 'My tasks', url: routes.myTasks(), icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Inbox', url: routes.inbox(), icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
    ],
  };
}
