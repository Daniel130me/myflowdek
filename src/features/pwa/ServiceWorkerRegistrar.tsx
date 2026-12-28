'use client';

import { useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { toast } from 'sonner';
import { SERVICE_WORKER_URL, SW_MESSAGES } from '@/shared/pwa/pwa-constants';
import { outboxChanged, requestReplay, setOutboxUser } from './outbox';
// Imported for its side effect: catches the browser's early install event.
import './install-prompt';

/** How often an open app checks for a new version (also on returning to the tab). */
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;
const UPDATE_TOAST_ID = 'app-update';

interface ReplayReport { sent: number; notSaved: Array<{ label: string; reason: string }> }

/**
 * Registers the service worker on every page, and handles what it reports:
 *   - a new version is ready → "Refresh" toast; the page reloads once the
 *     new worker has taken over, never in the middle of something unasked;
 *   - offline task changes were sent, or some could not be saved → toast;
 *   - the connection is back → ask the worker to send waiting changes.
 * It also tells the outbox who is signed in, so queued changes stay theirs.
 */
export function ServiceWorkerRegistrar() {
  const { data: session } = useSession();
  const userId = session?.user?.id ?? null;
  const reloading = useRef(false);

  useEffect(() => {
    setOutboxUser(userId);
    if (userId) void requestReplay();
  }, [userId]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    let registration: ServiceWorkerRegistration | undefined;
    let lastCheck = Date.now();
    // The very first worker also "takes over" (clients.claim); that must not reload the page.
    const hadController = Boolean(navigator.serviceWorker.controller);

    const offerUpdate = (waiting: ServiceWorker) => {
      toast('A new version of Swifter Manager is ready', {
        id: UPDATE_TOAST_ID,
        duration: Infinity,
        action: { label: 'Refresh', onClick: () => waiting.postMessage({ type: SW_MESSAGES.skipWaiting }) },
      });
    };

    const watch = (reg: ServiceWorkerRegistration) => {
      // A version may already be waiting from an earlier visit.
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const incoming = reg.installing;
        incoming?.addEventListener('statechange', () => {
          // "installed" with a controller present means an update, not the first install.
          if (incoming.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(incoming);
        });
      });
    };

    const checkForUpdate = () => {
      if (!registration || document.visibilityState !== 'visible') return;
      if (Date.now() - lastCheck < UPDATE_CHECK_INTERVAL_MS) return;
      lastCheck = Date.now();
      registration.update().catch(() => undefined);
    };

    const onControllerChange = () => {
      // The new version took over because the person pressed Refresh.
      if (!hadController || reloading.current) return;
      reloading.current = true;
      window.location.reload();
    };

    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== SW_MESSAGES.outboxReplayed) return;
      const report = event.data as ReplayReport;
      outboxChanged();
      if (report.sent > 0) toast.success(report.sent === 1 ? 'Your offline change was saved' : `Your ${report.sent} offline changes were saved`);
      for (const failure of report.notSaved) toast.error(`We couldn't save ${failure.label} made offline`, { description: failure.reason });
    };

    const onOnline = () => { void requestReplay(); };

    navigator.serviceWorker.register(SERVICE_WORKER_URL, { scope: '/' })
      .then((reg) => { registration = reg; watch(reg); })
      .catch(() => undefined); // Unsupported or blocked: the site works without it.

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    navigator.serviceWorker.addEventListener('message', onMessage);
    document.addEventListener('visibilitychange', checkForUpdate);
    window.addEventListener('online', onOnline);
    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      navigator.serviceWorker.removeEventListener('message', onMessage);
      document.removeEventListener('visibilitychange', checkForUpdate);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  return null;
}
