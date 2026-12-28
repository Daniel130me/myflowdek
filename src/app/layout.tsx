import type { Metadata, Viewport } from "next";
import React from "react";
import "./globals.css";
import { SessionProvider } from "@/components/providers/SessionProvider";
import { AppThemeProvider } from "@/components/providers/AppThemeProvider";
import {
  OG_IMAGE_ALT,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_PATH,
  OG_IMAGE_WIDTH,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TAGLINE,
  getSiteUrl,
} from "@/features/marketing/seo";
import { APP_THEME_COLOR } from "@/shared/pwa/pwa-constants";
import { ServiceWorkerRegistrar } from "@/features/pwa/ServiceWorkerRegistrar";

/**
 * Root metadata: the site-level defaults every public page inherits, plus
 * the Open Graph / Twitter card that WhatsApp, LinkedIn, X and Facebook
 * read when a link is shared. og:image is a pre-rendered 1200x630 PNG in
 * /public (see seo.ts) because those scrapers want absolute URLs, explicit
 * dimensions and a small, cacheable file.
 */
export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: `${SITE_NAME} — ${SITE_TAGLINE}`,
    template: `%s · ${SITE_NAME}`,
  },
  // Search/social copy describes the product, not the tech stack it is built on.
  description: SITE_DESCRIPTION,
  keywords: [
    'Swifter Manager',
    'project management',
    'task management',
    'workflow',
    'team collaboration',
    'kanban board',
    'gantt timeline',
    'free project management tool',
  ],
  authors: [{ name: `${SITE_NAME} Team` }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  applicationName: SITE_NAME,
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    locale: 'en_US',
    url: '/',
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: OG_IMAGE_PATH,
        width: OG_IMAGE_WIDTH,
        height: OG_IMAGE_HEIGHT,
        alt: OG_IMAGE_ALT,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    images: [OG_IMAGE_PATH],
  },
  // Installed app on iPhone/iPad: full screen, its own name and icon (the
  // manifest at /manifest.webmanifest covers Android and computers).
  appleWebApp: { capable: true, title: 'Swifter', statusBarStyle: 'default' },
  icons: { apple: '/icons/apple-touch-icon.png' },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 },
  },
};

/** Browser bar colour on phones, and the installed app's title bar. */
export const viewport: Viewport = {
  themeColor: APP_THEME_COLOR,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased bg-background text-foreground" suppressHydrationWarning>
        {/* Theme lives on <html> as a `dark` class (see globals.css tokens);
            public pages are always light (see AppThemeProvider).
            `suppressHydrationWarning` on <html> is required by next-themes'
            no-flash script. */}
        <AppThemeProvider>
          <SessionProvider>
            {children}
            {/* Installable app: offline page, update prompt, offline task changes, push. */}
            <ServiceWorkerRegistrar />
          </SessionProvider>
        </AppThemeProvider>
      </body>
    </html>
  );
}
