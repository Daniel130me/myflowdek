'use client';
import React from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html>
      <body>
        <div className="flex h-dvh flex-col items-center justify-center bg-background text-center text-foreground">
          <h1 className="mb-4 text-5xl">Error</h1>
          <h2 className="mb-6 text-2xl font-medium">Something went wrong!</h2>
          <p className="mb-8 text-base text-muted-foreground">{error?.message || 'An unexpected error occurred.'}</p>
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
