'use client';

import React, { useMemo, useState } from 'react';
import { MessageSquare, UserPlus, CalendarClock, ArrowRightLeft, CheckCircle2, AtSign, Check, Filter, Bell, BellOff, CheckCheck, BriefcaseBusiness } from 'lucide-react';
import { type Project } from '@/features/core/model';
import { Avatar, SectionHeader, useMemberDirectory } from '../ui';
import { useViewport } from '../../hooks/useViewport';
import type { InboxNotification } from '../../hooks/useNotifications';
import { formatDateTime } from '@/shared/utils/format';
import { dataColorStyle } from '@/features/core/model/palette';
import { cn } from '@/lib/utils';
import { notificationDestination } from '@/shared/notifications/destination';

interface InboxViewProps {
  /** Fetched notifications from `useNotifications`. */
  notifications: InboxNotification[];
  /** Total unread count (drives the badge + filter pill). */
  unreadCount: number;
  /** Loading flag from the hook. */
  loading: boolean;
  /** Mark a single notification as read. */
  onMarkAsRead: (id: string) => void;
  /** Mark every notification as read. */
  onMarkAllAsRead: () => void;
  /** Project registry (used to resolve project colour when the API doesn't
   *  return one — the notifications endpoint only returns the projectId). */
  projects: Record<string, Project>;
  /** Open what a notice is about; `destination` comes from notificationDestination. */
  onOpenNotification?: (entry: InboxNotification, destination: string) => void;
}

const ICON_MAP = {
  comment: MessageSquare,
  assignment: UserPlus,
  due_date: CalendarClock,
  status_change: ArrowRightLeft,
  completed: CheckCircle2,
  mentioned: AtSign,
  talent: BriefcaseBusiness,
};

/** Notification-type pills — closed enum → constant class strings (label text kept). */
const TYPE_LABEL: Record<string, { label: string; classes: string }> = {
  comment: { label: 'Comment', classes: 'bg-purple-soft text-purple' },
  assignment: { label: 'Assigned', classes: 'bg-teal-soft text-teal' },
  due_date: { label: 'Due Date', classes: 'bg-amber-soft text-amber' },
  status_change: { label: 'Status', classes: 'bg-accent text-accent-bright' },
  completed: { label: 'Completed', classes: 'bg-green-soft text-green' },
  mentioned: { label: 'Mentioned', classes: 'bg-pink-soft text-pink' },
  talent: { label: 'Talent', classes: 'bg-accent text-primary' },
};

/**
 * Inbox view — renders the authenticated user's notification feed.
 *
 * Phase 4 (item 8): the view no longer derives notifications from
 * `state.activityByProject` + `state.commentsByProject`. The parent passes
 * a fetched list from `useNotifications` (which calls
 * `GET /api/notifications`). Actor names are resolved via the
 * MemberDirectory; project colour falls back to the project registry, then
 * to a neutral grey.
 */
export function InboxView({
  notifications,
  unreadCount,
  loading,
  onMarkAsRead,
  onMarkAllAsRead,
  projects,
  onOpenNotification,
}: InboxViewProps) {
  const { isMobile } = useViewport();
  const { lookup } = useMemberDirectory();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const filtered = useMemo(
    () => (filter === 'unread' ? notifications.filter(n => !n.read) : notifications),
    [notifications, filter],
  );

  const filterBtnClasses = (active: boolean): string =>
    cn(
      'min-h-9 cursor-pointer rounded-btn border border-border px-3 py-1.5 text-[12.5px] font-semibold transition duration-150',
      active ? 'border-foreground bg-foreground text-white' : 'bg-muted text-foreground',
    );

  function fmtTime(iso: string): string {
    const d = new Date(iso);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    if (diff < 60_000) return 'just now';
    if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
    if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
    return formatDateTime(d);
  }

  return (
    <div>
      <SectionHeader
        title="Inbox"
        subtitle={`${unreadCount} unread notification${unreadCount !== 1 ? 's' : ''}`}
      />

      {/* Filter bar */}
      <div className="mb-4 flex items-center gap-1.5">
        <Filter size={14} className="text-muted-foreground" />
        {(['all', 'unread'] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)} className={filterBtnClasses(filter === f)}>
            {f === 'all' ? `All (${notifications.length})` : `Unread (${unreadCount})`}
          </button>
        ))}
        {unreadCount > 0 && (
          <button
            onClick={onMarkAllAsRead}
            title="Mark all as read"
            className="ml-auto flex min-h-9 cursor-pointer items-center gap-1.5 rounded-btn border border-border bg-card px-3 py-1.5 text-[12.5px] font-semibold text-primary"
          >
            <CheckCheck size={14} /> Mark all read
          </button>
        )}
      </div>

      {/* Notification list */}
      <div className="flex flex-col gap-2">
        {loading && notifications.length === 0 && (
          <div className="p-8 text-center text-muted-foreground">
            Loading notifications…
          </div>
        )}
        {filtered.map(entry => {
          const Icon = ICON_MAP[entry.type] || Bell;
          const typeMeta = TYPE_LABEL[entry.type] || TYPE_LABEL.status_change;
          const actor = lookup(entry.actorId);
          const project = projects[entry.projectId];
          const projectColor = project?.color ?? 'var(--muted-foreground)';
          const projectName = project?.name ?? '';
          const timeStr = fmtTime(entry.timestamp);
          const destination = notificationDestination(entry);

          return (
            <div
              key={entry.id}
              onClick={() => {
                if (!entry.read) onMarkAsRead(entry.id);
                if (destination) onOpenNotification?.(entry, destination);
              }}
              className={cn(
                'flex animate-motion-rise-in rounded-xl border border-border transition-shadow duration-150',
                isMobile ? 'px-3.5 py-3' : 'px-4 py-3.5',
                entry.read ? 'bg-card' : 'bg-accent-bright/[0.04]',
                destination && onOpenNotification ? 'cursor-pointer' : 'cursor-default',
              )}
              onMouseEnter={e => (e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.06)')}
              onMouseLeave={e => (e.currentTarget.style.boxShadow = 'none')}
            >
              {actor ? (
                <Avatar id={entry.actorId} size={isMobile ? 36 : 40} />
              ) : (
                <div className={cn('flex shrink-0 items-center justify-center rounded-full bg-muted', isMobile ? 'h-9 w-9' : 'h-10 w-10')}>
                  <Icon size={18} className="text-muted-foreground" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-1.5">
                  <span className={cn('rounded-md px-2 py-0.5 text-[10px] font-bold', typeMeta.classes)}>{typeMeta.label}</span>
                  {projectName && (
                    <span
                      className="rounded-md bg-(--data-color)/10 px-2 py-0.5 text-[10px] font-semibold text-(--data-color)"
                      style={dataColorStyle(projectColor)} // data-driven project color
                    >{projectName}</span>
                  )}
                </div>
                <div className={cn('mb-1 leading-[1.45] text-foreground', isMobile ? 'text-[13px]' : 'text-[13.5px]')}>{entry.message}</div>
                <div className="flex items-center gap-2">
                  <span className="text-[11.5px] text-muted-foreground">{timeStr}</span>
                  {actor?.name && (
                    <>
                      <span className="text-[11.5px] text-muted-foreground">·</span>
                      <span className="text-[11.5px] text-muted-foreground">{actor.name}</span>
                    </>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                {!entry.read && <div className="h-2 w-2 rounded-full bg-primary" />}
                {entry.read && <Check size={14} className="text-ink-faint" />}
              </div>
            </div>
          );
        })}
        {!loading && filtered.length === 0 && (
          <div className="p-12 text-center text-muted-foreground">
            <BellOff size={32} className="mb-3 inline-block text-border" />
            <div className="mb-1 text-[15px] font-semibold">No notifications</div>
            <div className="text-[13px]">Activity from your projects will appear here.</div>
          </div>
        )}
      </div>
    </div>
  );
}
