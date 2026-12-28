'use client';

import { useCallback, useEffect, useState } from 'react';
// The one service worker (public/sw.js), also registered on every page by ServiceWorkerRegistrar.
import { SERVICE_WORKER_URL } from '@/shared/pwa/pwa-constants';

/**
 * - unsupported: this browser cannot do web push (or iPhone Safari outside a Home Screen app)
 * - unavailable: push is not configured on the server yet
 * - blocked:     the person said no in the browser; only browser settings can undo it
 * - off / on:    ready to toggle
 */
export type PushState = 'loading' | 'unsupported' | 'unavailable' | 'blocked' | 'off' | 'on';

/** VAPID keys arrive base64url-encoded; PushManager wants raw bytes. */
function urlBase64ToBytes(base64Url: string): Uint8Array {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

function isPushSupported(): boolean {
  return typeof window !== 'undefined'
    && 'serviceWorker' in navigator
    && 'PushManager' in window
    && 'Notification' in window;
}

/**
 * Turn push notifications on or off for THIS device. Approval nudges then
 * arrive with Approve / Reject buttons where the platform supports them.
 */
export function usePushNotifications() {
  const [state, setState] = useState<PushState>('loading');
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!isPushSupported()) { setState('unsupported'); return; }
      try {
        const res = await fetch('/api/push/config');
        const { publicKey: key } = res.ok ? await res.json() : { publicKey: null };
        if (cancelled) return;
        if (!key) { setState('unavailable'); return; }
        setPublicKey(key);
        if (Notification.permission === 'denied') { setState('blocked'); return; }
        const registration = await navigator.serviceWorker.getRegistration(SERVICE_WORKER_URL);
        const existing = await registration?.pushManager.getSubscription();
        if (!cancelled) setState(existing ? 'on' : 'off');
      } catch {
        if (!cancelled) setState('unavailable');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const enable = useCallback(async () => {
    if (!publicKey) return;
    setBusy(true);
    setError(null);
    try {
      // Must run from the click: browsers only show the prompt for a user gesture.
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') { setState(permission === 'denied' ? 'blocked' : 'off'); return; }
      const registration = await navigator.serviceWorker.register(SERVICE_WORKER_URL);
      await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription()
        ?? await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToBytes(publicKey) as BufferSource,
        });
      const res = await fetch('/api/push/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subscription.toJSON()),
      });
      if (!res.ok) throw new Error('save failed');
      setState('on');
    } catch {
      setError('Could not turn on notifications on this device. Please try again.');
    } finally {
      setBusy(false);
    }
  }, [publicKey]);

  const disable = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const registration = await navigator.serviceWorker.getRegistration(SERVICE_WORKER_URL);
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        // Tell the server first so no push is sent to a dead address.
        await fetch('/api/push/subscriptions', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }
      setState('off');
    } catch {
      setError('Could not turn off notifications. Please try again.');
    } finally {
      setBusy(false);
    }
  }, []);

  return { state, busy, error, enable, disable };
}
