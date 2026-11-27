import React from 'react';
import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex h-dvh flex-col items-center justify-center bg-background text-center text-foreground">
      <h1 className="mb-4 text-5xl">404</h1>
      <h2 className="mb-6 text-2xl font-medium">Page Not Found</h2>
      <p className="mb-8 text-base text-muted-foreground">The page you are looking for doesn't exist or has been moved.</p>
      {/* WCAG AA on white (see COLORS.accent) — fixed #C2410C on purpose:
          bg-primary would flip to #FE8029 in dark mode and fail AA. */}
      <Link
        href="/"
        className="rounded-lg bg-[#C2410C] px-6 py-3 font-semibold text-white no-underline shadow-[0_4px_6px_-1px_rgba(0,0,0,0.1)]"
      >
        Go back home
      </Link>
    </div>
  );
}
