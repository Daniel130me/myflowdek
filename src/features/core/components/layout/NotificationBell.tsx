'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, X, CheckCheck } from 'lucide-react';
import { notificationDestination } from '@/shared/notifications/destination';
import { formatDate } from '@/shared/utils/format';
import { dataColorStyle } from '@/features/core/model/palette';
import { cn } from '@/lib/utils';
import { useViewport } from '../../hooks/useViewport';
import { PushToggle } from './PushToggle';

interface NotificationItem {
  id: string;
  type: string;
  message: string;
  readAt: string | null;
  createdAt: string;
  actor?: { id: string; name: string | null; avatarColor: string | null };
  projectId?: string | null;
  taskId?: string | null;
  link?: string | null;
}

/**
 * Notification bell icon with unread badge + dropdown panel.
 *
 * Polls GET /api/notifications?count=true every 30s for the unread count.
 * When the bell is clicked, opens a dropdown showing recent notifications.
 * Supports mark-one-read (PATCH) and mark-all-read (POST).
 *
 * Polling is acceptable initially; realtime delivery can come later.
 */
const POLL_INTERVAL_MS = 30_000;

export function NotificationBell() {
  const router = useRouter();
  const { isMobile } = useViewport();
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  // A failed list fetch used to be swallowed (.catch(() => {})) and rendered
  // as "No notifications" — indistinguishable from a genuinely empty inbox
  // (audit Table 5.1). Track it so the panel can offer a retry.
  const [listError, setListError] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);

  // Close and hand keyboard focus back to the bell (audit Table 6.1 —
  // the panel is a transient dialog; focus must not be lost on dismiss).
  const closePanel = useCallback(() => {
    setOpen(false);
    bellRef.current?.focus();
  }, []);

  // Poll unread count.
  useEffect(() => {
    const fetchCount = async () => {
      try {
        const res = await fetch('/api/notifications?count=true');
        if (res.ok) {
          const data = await res.json();
          setUnreadCount(data.unreadCount ?? 0);
        }
      } catch { /* network error — keep last count */ }
    };
    fetchCount();
    const interval = setInterval(fetchCount, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, []);

  // Close on Escape (audit H-23 — the cheat sheet promises Esc dismisses).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closePanel(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, closePanel]);

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  // Fetch full list when opened.
  const loadList = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await fetch('/api/notifications?limit=20');
      if (!res.ok) throw new Error('Failed to load notifications');
      const data = await res.json();
      setNotifications(data.notifications ?? []);
      setListError(false);
    } catch {
      setListError(true);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadList();
  }, [open, loadList]);

  const handleMarkRead = useCallback(async (id: string) => {
    try { const res = await fetch(`/api/notifications/${id}/read`, { method: 'PATCH' }); if (!res.ok) throw new Error(); } catch { setListError(true); return; }
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, readAt: new Date().toISOString() } : n));
    setUnreadCount(prev => Math.max(0, prev - 1));
  }, []);

  const handleMarkAllRead = useCallback(async () => {
    try { const res = await fetch('/api/notifications/read-all', { method: 'POST' }); if (!res.ok) throw new Error(); } catch { setListError(true); return; }
    setNotifications(prev => prev.map(n => ({ ...n, readAt: new Date().toISOString() })));
    setUnreadCount(0);
  }, []);

  const fmtTime = (iso: string) => {
    const d = new Date(iso);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    if (diff < 60_000) return 'just now';
    if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
    if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
    return formatDate(d);
  };

  return (
    <div ref={ref} className="relative">
      <button
        ref={bellRef}
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Notifications"
        className="relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-btn border-0 bg-transparent"
      >
        <Bell size={18} className="text-muted-foreground" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-lg bg-red px-1 text-[10px] font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Notifications"
          className={cn("z-[200] overflow-y-auto overscroll-contain rounded-xl border border-border bg-card text-card-foreground shadow-[0_8px_32px_rgba(0,0,0,0.12)]", isMobile ? "fixed inset-x-3 top-[calc(56px+env(safe-area-inset-top,0px))] max-h-[calc(100dvh-136px)]" : "absolute top-full right-0 mt-2 max-h-[480px] w-[360px]")}
        >
          {/* Header */}
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-card px-4 py-2">
            <span className="text-sm font-bold text-foreground">
              Notifications {unreadCount > 0 && `(${unreadCount})`}
            </span>
            <div className="flex gap-2">
              {unreadCount > 0 && (
                <button
                  onClick={handleMarkAllRead}
                  title="Mark all as read"
                  aria-label="Mark all as read"
                  className="flex size-11 items-center justify-center rounded-lg text-foreground hover:bg-muted"
                >
                  <CheckCheck size={16} className="text-primary" />
                </button>
              )}
              <button
                onClick={closePanel}
                aria-label="Close notifications"
                className="flex size-11 items-center justify-center rounded-lg text-foreground hover:bg-muted"
              >
                <X size={16} className="text-muted-foreground" />
              </button>
            </div>
          </div>

          <PushToggle />

          {/* List */}
          {loadingList ? (
            <div className="p-6 text-center text-[13px] text-muted-foreground">
              Loading…
            </div>
          ) : listError ? (
            <div className="p-6 text-center text-[13px] text-muted-foreground">
              <div className="mb-2">Couldn't load notifications.</div>
              <button
                onClick={() => void loadList()}
                className="cursor-pointer rounded-lg border border-border bg-muted px-3.5 py-1.5 text-[12.5px] font-semibold text-foreground"
              >
                Retry
              </button>
            </div>
          ) : notifications.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-muted-foreground">
              No notifications
            </div>
          ) : (
            notifications.map(n => (
              <button
                key={n.id}
                type="button"
                /* Screen readers must get the unread state, not just the
                   orange dot (audit Table 6.1). */
                aria-label={`${n.readAt ? '' : 'Unread: '}${n.message}, ${fmtTime(n.createdAt)}`}
                onClick={() => {
                  if (!n.readAt) void handleMarkRead(n.id);
                  // Open what the notice is about (a task, invitation, contract…).
                  const destination = notificationDestination(n);
                  if (destination) router.push(destination);
                  closePanel();
                }}
                className={cn(
                  'flex w-full cursor-pointer gap-2.5 border-0 border-b border-line-soft px-4 py-2.5 text-left font-[inherit]',
                  n.readAt ? 'bg-transparent' : 'bg-accent-bright/4',
                )}
              >
                {/* Actor avatar — color is account data (CSS-var bridge). */}
                <div
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-(--data-color) text-[11px] font-semibold text-white"
                  style={dataColorStyle(n.actor?.avatarColor ?? '#C2410C')}
                >
                  {n.actor?.name?.[0]?.toUpperCase() ?? '?'}
                </div>
                {/* Content */}
                <div className="min-w-0 flex-1">
                  <div className={cn('break-words text-sm text-foreground', n.readAt ? 'font-normal' : 'font-semibold')}>
                    {n.message}
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground">
                    {fmtTime(n.createdAt)}
                  </div>
                </div>
                {!n.readAt && (
                  <div className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                )}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
