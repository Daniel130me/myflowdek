'use client';

import React, { useState } from 'react';
import { Bug, Lightbulb, X } from 'lucide-react';
import { Modal } from '@/features/core/components/ui/Modal';
import { useViewport } from '@/features/core/hooks/useViewport';
import { readApiMessage } from '@/features/talent/types';
import { cn } from '@/lib/utils';

/**
 * "Send feedback": an idea or a problem report from anywhere in the app.
 * The page the person is on is sent as a path (no query string), so the team
 * can see where a problem happened. Replies go to their account email.
 */

/** Matches SUPPORT_MESSAGE_MIN_LENGTH / _MAX_LENGTH on the server. */
const MIN_LENGTH = 5;
const MAX_LENGTH = 5000;

const KINDS = [
  { value: 'FEEDBACK', label: 'Idea or feedback', icon: Lightbulb, placeholder: 'What would make Swifter Manager better for you?' },
  { value: 'BUG', label: 'Something is wrong', icon: Bug, placeholder: 'What happened, and what did you expect to happen?' },
] as const;
type Kind = (typeof KINDS)[number]['value'];

export function FeedbackDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { isMobile } = useViewport();
  const [kind, setKind] = useState<Kind>('FEEDBACK');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const close = () => {
    onClose();
    // Start fresh next time, but keep a draft if they only closed by accident before sending.
    if (sent) {
      setSent(false);
      setMessage('');
      setKind('FEEDBACK');
    }
    setError('');
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (message.trim().length < MIN_LENGTH) {
      setError(`Write at least ${MIN_LENGTH} characters.`);
      return;
    }
    setSending(true);
    setError('');
    try {
      const res = await fetch('/api/support/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, message: message.trim(), pagePath: window.location.pathname }),
      });
      if (!res.ok) throw new Error(await readApiMessage(res));
      setSent(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Your message was not sent. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const active = KINDS.find((option) => option.value === kind) ?? KINDS[0];

  return (
    <Modal
      open={open}
      onClose={close}
      label="Send feedback"
      labelId="feedback-dialog-title"
      variant={isMobile ? 'full' : 'center'}
      className={cn('p-5', isMobile && 'pt-[calc(20px+env(safe-area-inset-top,0px))] pb-[calc(20px+env(safe-area-inset-bottom,0px))]')}
    >
      <div className="mb-4 flex items-center justify-between">
        <h2 id="feedback-dialog-title" className="m-0 text-lg font-bold text-foreground">Send feedback</h2>
        <button type="button" onClick={close} aria-label="Close" className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-foreground hover:bg-muted">
          <X size={20} />
        </button>
      </div>

      {sent ? (
        <div role="status">
          <p className="mb-5 text-sm text-foreground">Thank you. We read every message, and we reply by email when there is something to follow up.</p>
          <button type="button" onClick={close} className="min-h-11 w-full cursor-pointer rounded-btn border-0 bg-primary text-sm font-semibold text-primary-foreground">
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={submit}>
          <fieldset className="m-0 mb-4 grid grid-cols-2 gap-2 border-0 p-0">
            <legend className="sr-only">What kind of message is this?</legend>
            {KINDS.map((option) => {
              const Icon = option.icon;
              const selected = option.value === kind;
              return (
                <label
                  key={option.value}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-center gap-2 rounded-btn border-[1.5px] px-3 py-2 text-[13px] font-semibold',
                    selected ? 'border-primary bg-accent text-accent-dark' : 'border-border bg-card text-foreground',
                  )}
                >
                  <input type="radio" name="feedback-kind" value={option.value} checked={selected} onChange={() => setKind(option.value)} className="sr-only" />
                  <Icon size={16} aria-hidden="true" />
                  {option.label}
                </label>
              );
            })}
          </fieldset>

          <label htmlFor="feedback-message" className="mb-1.5 block text-[13px] font-semibold text-foreground">Your message</label>
          <textarea
            id="feedback-message"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={MAX_LENGTH}
            rows={6}
            placeholder={active.placeholder}
            className="mb-1 w-full resize-y rounded-btn border border-border bg-background p-3 text-base text-foreground outline-none focus:border-primary md:text-sm"
          />
          <p className="mb-4 text-xs text-muted-foreground">We include the page you are on, and reply to your account email.</p>

          {error && <p role="alert" className="mb-3 text-[13px] text-red">{error}</p>}

          <button
            type="submit"
            disabled={sending}
            className="min-h-11 w-full cursor-pointer rounded-btn border-0 bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {sending ? 'Sending…' : 'Send'}
          </button>
        </form>
      )}
    </Modal>
  );
}
