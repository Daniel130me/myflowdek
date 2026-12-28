import { z } from 'zod';
import type { SupportMessageKind, SupportMessageStatus } from '@prisma/client';
import { db } from '@/server/db/client';
import { sendEmail } from '@/server/email/service';
import { ServiceError } from '@/server/http/errors';
import { toSafePath } from '@/shared/http/safe-path';
import { getSupportRecipients } from './support-contact';

/**
 * Messages to the Swifter Manager team: the public contact form and in-app
 * feedback. Each one is stored (so nothing is lost if email fails) and
 * emailed to the support address with the sender as reply-to.
 */

export const SUPPORT_MESSAGE_MIN_LENGTH = 5;
export const SUPPORT_MESSAGE_MAX_LENGTH = 5000;
const NAME_MAX_LENGTH = 100;
/** Admin list page size. */
export const SUPPORT_LIST_LIMIT = 50;

const messageField = z
  .string()
  .trim()
  .min(SUPPORT_MESSAGE_MIN_LENGTH, `Write at least ${SUPPORT_MESSAGE_MIN_LENGTH} characters.`)
  .max(SUPPORT_MESSAGE_MAX_LENGTH, `Keep it under ${SUPPORT_MESSAGE_MAX_LENGTH} characters.`);

/**
 * The public contact form. `website` is a honeypot: the field is hidden from
 * people, so anything typed there came from a bot.
 */
export const contactMessageSchema = z.object({
  // One line only: the name goes into an email subject.
  name: z.string().trim().min(1, 'Enter your name.').max(NAME_MAX_LENGTH).regex(/^[^\r\n]*$/, 'Use one line for your name.'),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(254),
  message: messageField,
  website: z.string().optional(),
});
export type ContactMessageInput = z.infer<typeof contactMessageSchema>;

/** Kinds a signed-in person can pick in the feedback dialog. */
export const FEEDBACK_KINDS = ['FEEDBACK', 'BUG'] as const satisfies readonly SupportMessageKind[];

export const feedbackSchema = z.object({
  kind: z.enum(FEEDBACK_KINDS),
  message: messageField,
  /** The page they were on; stored as a path only. */
  pagePath: z.string().max(2000).optional(),
});
export type FeedbackInput = z.infer<typeof feedbackSchema>;

export const updateSupportMessageSchema = z.object({ status: z.enum(['NEW', 'RESOLVED']) });

/** True when the honeypot was filled in, i.e. the sender is a bot. */
export function isLikelyBot(input: { website?: string }): boolean {
  return Boolean(input.website?.trim());
}

const KIND_LABEL: Record<SupportMessageKind, string> = {
  CONTACT: 'Contact message',
  FEEDBACK: 'Feedback',
  BUG: 'Problem report',
};

async function emailTeam(message: {
  kind: SupportMessageKind;
  name: string | null;
  email: string;
  body: string;
  pagePath: string | null;
}) {
  const recipients = await getSupportRecipients();
  // Account names come from the database, but keep the subject to one line regardless.
  const name = message.name?.replace(/[\r\n]+/g, ' ').trim() || null;
  const from = name ? `${name} <${message.email}>` : message.email;
  const lines = [
    `${KIND_LABEL[message.kind]} from ${from}`,
    message.pagePath ? `Page: ${message.pagePath}` : null,
    '',
    message.body,
    '',
    'Reply to this email to answer them. It is also on the admin page.',
  ].filter((line): line is string => line !== null);

  // One send per recipient; a failure is logged by sendEmail and the message
  // stays on the admin page, so the sender is never shown an error for it.
  await Promise.all(
    recipients.map((to) =>
      sendEmail({
        to,
        subject: `[Swifter Manager] ${KIND_LABEL[message.kind]}${name ? ` from ${name}` : ''}`,
        text: lines.join('\n'),
        replyTo: message.email,
      }),
    ),
  );
}

/** Store and forward a contact-form message. */
export async function createContactMessage(input: ContactMessageInput, userId: string | null) {
  const created = await db.supportMessage.create({
    data: { kind: 'CONTACT', userId, name: input.name, email: input.email, message: input.message },
    select: { id: true },
  });
  await emailTeam({ kind: 'CONTACT', name: input.name, email: input.email, body: input.message, pagePath: null });
  return created;
}

/** Store and forward in-app feedback from a signed-in person. */
export async function createFeedback(
  sender: { id: string; email: string; name: string | null },
  input: FeedbackInput,
) {
  const pagePath = toSafePath(input.pagePath);
  const created = await db.supportMessage.create({
    data: { kind: input.kind, userId: sender.id, name: sender.name, email: sender.email, message: input.message, pagePath },
    select: { id: true },
  });
  await emailTeam({ kind: input.kind, name: sender.name, email: sender.email, body: input.message, pagePath });
  return created;
}

/** Newest first, for the admin page. */
export async function listSupportMessages(status: SupportMessageStatus) {
  return db.supportMessage.findMany({
    where: { status },
    orderBy: { createdAt: 'desc' },
    take: SUPPORT_LIST_LIMIT,
    select: { id: true, kind: true, status: true, name: true, email: true, message: true, pagePath: true, createdAt: true, resolvedAt: true },
  });
}

/** Mark a message handled, or reopen it. */
export async function setSupportMessageStatus(id: string, status: SupportMessageStatus) {
  const updated = await db.supportMessage.updateMany({
    where: { id },
    data: { status, resolvedAt: status === 'RESOLVED' ? new Date() : null },
  });
  if (updated.count === 0) throw new ServiceError('That message no longer exists.', 404);
}
