'use client';

import React from 'react';
import { BellRing } from 'lucide-react';
import { usePushNotifications } from '../../hooks/usePushNotifications';

/**
 * One line at the top of the notifications panel: get approvals and other
 * nudges on this device, answerable from the notification itself.
 * Renders nothing where push cannot work, so it never offers a dead switch.
 */
export function PushToggle() {
  const { state, busy, error, enable, disable } = usePushNotifications();
  if (state === 'loading' || state === 'unavailable') return null;

  let text: string;
  let action: React.ReactNode = null;
  switch (state) {
    case 'unsupported':
      text = 'On iPhone, add Swifter Manager to your Home Screen to get notifications.';
      break;
    case 'blocked':
      text = 'Notifications are blocked for this site. Allow them in your browser settings.';
      break;
    case 'on':
      text = 'Notifications are on for this device.';
      action = <button type="button" onClick={() => void disable()} disabled={busy} className="min-h-9 shrink-0 cursor-pointer rounded-lg px-2 text-xs font-semibold text-muted-foreground hover:bg-muted disabled:opacity-50">Turn off</button>;
      break;
    default:
      text = 'Approve or reject straight from a notification.';
      action = <button type="button" onClick={() => void enable()} disabled={busy} className="min-h-9 shrink-0 cursor-pointer rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50">{busy ? 'Turning on…' : 'Turn on'}</button>;
  }

  return (
    <div className="border-b border-border bg-accent/50 px-4 py-2">
      <div className="flex items-center gap-2.5">
        <BellRing size={15} className="shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 flex-1 text-xs text-foreground">{text}</span>
        {action}
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-red">{error}</p>}
    </div>
  );
}
