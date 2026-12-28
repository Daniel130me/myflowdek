'use client';

import React, { useState } from 'react';
import { readApiMessage } from '@/features/talent/types';

/**
 * The public contact form. The "website" field is a honeypot: it is hidden
 * from people (and from screen readers), so only bots fill it in.
 */

/** Matches SUPPORT_MESSAGE_MIN_LENGTH / _MAX_LENGTH on the server. */
const MIN_LENGTH = 5;
const MAX_LENGTH = 5000;

const FIELD = 'min-h-11 w-full rounded-xl border border-border bg-card px-3.5 text-base text-foreground outline-none focus:border-primary';

export function ContactForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (message.trim().length < MIN_LENGTH) {
      setError(`Write at least ${MIN_LENGTH} characters.`);
      return;
    }
    setSending(true);
    setError('');
    try {
      const res = await fetch('/api/support/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), message: message.trim(), website }),
      });
      if (!res.ok) throw new Error(await readApiMessage(res));
      setSent(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Your message was not sent. Please try again.');
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <div role="status" className="rounded-xl border border-border bg-card p-5">
        <p className="mb-1 font-semibold">Thanks, your message is on its way.</p>
        <p className="text-sm text-muted-foreground">We reply by email to {email.trim()}.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate={false}>
      <div>
        <label htmlFor="contact-name" className="mb-1.5 block text-sm font-semibold">Your name</label>
        <input id="contact-name" required maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
      </div>
      <div>
        <label htmlFor="contact-email" className="mb-1.5 block text-sm font-semibold">Email</label>
        <input id="contact-email" type="email" required maxLength={254} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD} />
      </div>
      <div>
        <label htmlFor="contact-message" className="mb-1.5 block text-sm font-semibold">How can we help?</label>
        <textarea
          id="contact-message"
          required
          rows={6}
          maxLength={MAX_LENGTH}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className={`${FIELD} resize-y py-3`}
        />
      </div>
      {/* Honeypot: off-screen and out of the tab order and accessibility tree. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="contact-website">Website</label>
        <input id="contact-website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </div>

      {error && <p role="alert" className="text-sm text-red">{error}</p>}

      <button
        type="submit"
        disabled={sending}
        className="min-h-11 w-full cursor-pointer rounded-xl border-0 bg-primary px-6 text-sm font-semibold text-primary-foreground disabled:opacity-60 sm:w-auto"
      >
        {sending ? 'Sending…' : 'Send message'}
      </button>
    </form>
  );
}
