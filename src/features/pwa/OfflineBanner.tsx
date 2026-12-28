'use client';

import { useEffect, useState } from 'react';
import { CloudOff, RefreshCw } from 'lucide-react';
import { countWaiting, onOutboxChange } from './outbox';

/**
 * A slim bar while offline, or while task changes made offline are still
 * waiting to be sent. Says plainly what works without a connection.
 */
export function OfflineBanner() {
  const [online, setOnline] = useState(true);
  const [waiting, setWaiting] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => { void countWaiting().then((count) => { if (!cancelled) setWaiting(count); }); };
    const update = () => { setOnline(navigator.onLine); refresh(); };
    update();
    const unsubscribe = onOutboxChange(refresh);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      cancelled = true;
      unsubscribe();
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  if (online && waiting === 0) return null;

  const changes = waiting === 1 ? '1 change' : `${waiting} changes`;
  return (
    <div role="status" className="flex animate-motion-fade-in items-center gap-2 border-b border-amber bg-amber-soft px-4 py-2 text-[13px] text-foreground">
      {online ? <RefreshCw size={15} className="shrink-0 text-amber" aria-hidden="true" /> : <CloudOff size={15} className="shrink-0 text-amber" aria-hidden="true" />}
      <span>
        {online
          ? `Sending ${changes} you made offline…`
          : `You're offline. Changes to tasks are kept on this device and sent when you're back online${waiting > 0 ? ` (${changes} waiting)` : ''}. Other changes need a connection.`}
      </span>
    </div>
  );
}
