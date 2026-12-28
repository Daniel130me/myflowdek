'use client';

import { useCallback, useEffect, useState } from 'react';
import { Inbox } from 'lucide-react';
import { readApiMessage } from '@/features/talent/types';
import { formatDateTime } from '@/shared/utils/format';
import { cn } from '@/lib/utils';

/** One message as GET /api/admin/support returns it. */
interface SupportMessageView {
  id: string;
  kind: 'CONTACT' | 'FEEDBACK' | 'BUG';
  status: 'NEW' | 'RESOLVED';
  name: string | null;
  email: string;
  message: string;
  pagePath: string | null;
  createdAt: string;
}

const KIND_LABEL: Record<SupportMessageView['kind'], string> = {
  CONTACT: 'Contact',
  FEEDBACK: 'Feedback',
  BUG: 'Problem',
};

const KIND_PILL: Record<SupportMessageView['kind'], string> = {
  CONTACT: 'bg-muted text-muted-foreground',
  FEEDBACK: 'bg-green-soft text-green',
  BUG: 'bg-red-soft text-red',
};

type Tab = SupportMessageView['status'];

/**
 * Contact messages and in-app feedback, newest first. Each was also emailed
 * to the support address; replying there reaches the sender. "Done" files a
 * message away, and it can be reopened from the Done tab.
 */
export function SupportMessagesPanel({ cardClassName }: { cardClassName: string }) {
  const [tab, setTab] = useState<Tab>('NEW');
  const [messages, setMessages] = useState<SupportMessageView[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async (status: Tab) => {
    setMessages(null);
    const res = await fetch(`/api/admin/support?status=${status}`);
    if (res.ok) setMessages((await res.json()).messages);
    else setError(await readApiMessage(res));
  }, []);

  useEffect(() => { void load(tab); }, [load, tab]);

  const setStatus = async (id: string, status: Tab) => {
    setBusyId(id);
    setError('');
    try {
      const res = await fetch(`/api/admin/support/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error(await readApiMessage(res));
      setMessages((current) => current?.filter((message) => message.id !== id) ?? null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'That did not save.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className={cardClassName}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold"><Inbox size={16} /> Messages and feedback</h2>
        <div role="tablist" aria-label="Message status" className="flex gap-1">
          {(['NEW', 'RESOLVED'] as const).map((status) => (
            <button
              key={status}
              role="tab"
              aria-selected={tab === status}
              onClick={() => setTab(status)}
              className={cn('min-h-9 cursor-pointer rounded-btn border px-3 text-[12px] font-semibold', tab === status ? 'border-primary bg-accent text-accent-dark' : 'border-border bg-card text-foreground')}
            >
              {status === 'NEW' ? 'New' : 'Done'}
            </button>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="mb-2 text-[13px] text-red">{error}</p>}

      {messages === null ? (
        <p className="text-[13px] text-ink-faint">Loading…</p>
      ) : messages.length === 0 ? (
        <p className="text-[13px] text-ink-faint">{tab === 'NEW' ? 'No new messages.' : 'Nothing filed yet.'}</p>
      ) : (
        <ul className="m-0 max-h-[420px] list-none space-y-3 overflow-y-auto p-0">
          {messages.map((message) => (
            <li key={message.id} className="rounded-lg border border-line-soft p-3">
              <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[12px]">
                <span className={cn('rounded-md px-2 py-0.5 font-semibold', KIND_PILL[message.kind])}>{KIND_LABEL[message.kind]}</span>
                <a href={`mailto:${message.email}`} className="font-semibold text-primary no-underline">{message.name ?? message.email}</a>
                <span className="text-ink-faint">{formatDateTime(new Date(message.createdAt))}</span>
                {message.pagePath && <span className="text-ink-faint">on {message.pagePath}</span>}
              </div>
              <p className="mb-2 whitespace-pre-wrap break-words text-[13px] text-foreground">{message.message}</p>
              <button
                type="button"
                disabled={busyId === message.id}
                onClick={() => setStatus(message.id, tab === 'NEW' ? 'RESOLVED' : 'NEW')}
                className="cursor-pointer border-0 bg-transparent p-0 text-[12px] font-semibold text-primary underline disabled:opacity-50"
              >
                {tab === 'NEW' ? 'Mark done' : 'Reopen'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
