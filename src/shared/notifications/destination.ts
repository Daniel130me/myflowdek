import { routes } from '@/shared/navigation/routes';
import { toSafeRedirect } from '@/shared/navigation/safe-redirect';

/** The fields a notice carries that say where it leads. */
export interface NotificationTarget {
  link?: string | null;
  projectId?: string | null;
  taskId?: string | null;
}

/**
 * Where tapping a notice goes, or null when it leads nowhere.
 *
 * An explicit `link` wins (Talent notices point at an invitation, contract
 * or proposal page); it is re-checked as a same-origin path even though only
 * the server writes it. Otherwise the project/task fields are used, as
 * before.
 */
export function notificationDestination(target: NotificationTarget): string | null {
  const link = toSafeRedirect(target.link);
  if (link) return link;
  if (target.projectId && target.taskId) return routes.task(target.projectId, target.taskId);
  if (target.projectId) return routes.projectOverview(target.projectId);
  return null;
}

/** Talent Network notices share one prefix (see server/talent/talent-notifications.ts). */
export function isTalentNotification(type: string): boolean {
  return type.startsWith('talent_');
}
