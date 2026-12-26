import type { AccountFocus } from '@/shared/account/account-focus';
import { routes } from './routes';

/**
 * Where a signed-in, set-up person lands when nothing else asked for a page
 * (after sign-in, from the brand logo): the "needs you" Today page, so the
 * first thing they see is what wants them — not a list to dig through.
 */
export function homeRouteFor(focus: AccountFocus): string {
  return focus === 'FREELANCE' ? routes.freelancerHome() : routes.today();
}

/** The first-run setup that matches what the person signed up to do. */
export function onboardingRouteFor(focus: AccountFocus): string {
  return focus === 'FREELANCE' ? routes.freelancerOnboarding() : routes.onboarding();
}
