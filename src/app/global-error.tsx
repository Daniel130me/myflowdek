'use client';

import React, { useEffect } from 'react';
import { reportClientError } from '@/shared/errors/report-client-error';

/**
 * Last-resort screen when the root layout itself crashes (every other crash
 * is caught by a section's error.tsx and keeps the app around it). It
 * replaces the whole document, so it carries its own <html> and <body>.
 * The technical message is reported, never shown.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportClientError(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <div className="flex h-dvh flex-col items-center justify-center bg-background px-6 text-center text-foreground">
          <h1 className="mb-4 text-3xl font-bold">Something went wrong</h1>
          <p className="mb-8 max-w-md text-base text-muted-foreground">
            We have been told about it automatically. Please try again in a moment.
          </p>
          {/* WCAG AA on white (see COLORS.accent) — fixed #C2410C on purpose:
              bg-primary would flip to #FE8029 in dark mode and fail AA. */}
          <button
            onClick={() => reset()}
            className="cursor-pointer rounded-lg border-0 bg-[#C2410C] px-6 py-3 font-semibold text-white shadow-[0_4px_6px_-1px_rgba(0,0,0,0.1)]"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
