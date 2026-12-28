'use client';

import { RouteError } from '@/components/errors/RouteError';
import { routes } from '@/shared/navigation/routes';

/** Shown in place of a page in this section that crashed; the rest of the layout stays. */
export default function SectionError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError error={error} reset={reset} homeHref={routes.admin()} homeLabel={'Back to the admin page'} />;
}
