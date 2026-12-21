'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { InboxView } from '@/features/core/components/views';
import { useAppStore } from '@/features/core/store/useAppStore';
import { useNotifications } from '@/features/core/hooks/useNotifications';

/**
 * Inbox page.
 *
 * Phase 4 (item 8): the page now fetches from `GET /api/notifications`
 * via `useNotifications` instead of deriving entries from
 * `state.activityByProject` + `state.commentsByProject`. The server
 * creates real Notification rows on assign/reply/mention/due-date, so the
 * inbox is consistent across devices and sessions.
 */
export default function InboxRoutePage() {
  const router = useRouter();
  const state = useAppStore();
  const { notifications, unreadCount, loading, markAsRead, markAllAsRead } = useNotifications();

  return (
    <InboxView
      notifications={notifications}
      unreadCount={unreadCount}
      loading={loading}
      onMarkAsRead={markAsRead}
      onMarkAllAsRead={markAllAsRead}
      projects={state.projects}
      onOpenNotification={(entry, destination) => {
        // Project notices also switch the open project, as before.
        if (entry.projectId) state.openProject(entry.projectId);
        router.push(destination);
      }}
    />
  );
}
