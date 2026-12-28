'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { reportClientError } from '@/shared/errors/report-client-error';
import { routes } from '@/shared/navigation/routes';

/**
 * What a person sees when part of a page crashes. Used by each route
 * group's error.tsx, so the rest of the app (navigation, header) keeps
 * working and only the broken part is replaced.
 *
 * The technical message is never shown: it can be confusing or reveal
 * internals. It goes to the team instead (reportClientError).
 */
export function RouteError({
  error,
  reset,
  homeHref = routes.home(),
  homeLabel = 'Go to the home page',
}: {
  error: Error & { digest?: string };
  reset: () => void;
  homeHref?: string;
  homeLabel?: string;
}) {
  useEffect(() => {
    reportClientError(error);
  }, [error]);

  return (
    <div role="alert" className="flex min-h-[50dvh] flex-col items-center justify-center px-6 py-12 text-center text-foreground">
      <AlertTriangle size={36} className="mb-4 text-amber" aria-hidden="true" />
      <h1 className="mb-2 text-xl font-bold">Something went wrong on this page</h1>
      <p className="mb-6 max-w-md text-sm text-muted-foreground">
        We have been told about it automatically. Try again, and if it keeps happening, let us know what you were doing.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="min-h-11 cursor-pointer rounded-btn border-0 bg-primary px-5 text-sm font-semibold text-primary-foreground"
        >
          Try again
        </button>
        <Link href={homeHref} className="inline-flex min-h-11 items-center rounded-btn border border-border px-5 text-sm font-semibold text-foreground no-underline">
          {homeLabel}
        </Link>
        <Link href={routes.contact()} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-primary no-underline">
          Contact support
        </Link>
      </div>
    </div>
  );
}
