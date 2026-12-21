import React from 'react';
import { SiteHeader } from '@/features/marketing/components/SiteHeader';
import { SiteFooter } from '@/features/marketing/components/SiteFooter';

/**
 * Chrome for the public marketing pages (/, /features, /pricing,
 * /security): the sticky site header and the footer. Legal and auth pages
 * live outside this group and keep their own layouts.
 */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
