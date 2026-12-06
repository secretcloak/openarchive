import 'server-only';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/db';
import { CONTACT_TOPICS } from '@/db/schema';
import { emailSchema, fieldErrors, type FieldErrors } from '@/lib/validation';
import { audit } from './audit';
import type { PublicUser } from './auth';
import { env } from './env';
import { hit } from './rate-limit';
import { sendMail } from './mailer';
import { shortenIp } from './reports';

const { contactMessages, users } = schema;

export type ContactTopic = (typeof CONTACT_TOPICS)[number];

export const TOPIC_LABELS: Record<ContactTopic, string> = {
  general: 'General question',
  help: 'Help with my account or uploads',
  accessibility: 'Accessibility problem',
  press: 'Press or research',
  partnership: 'Partnership or donating a collection',
};

/** How quickly the team aims to answer (shown on the Contact page). */
export const CONTACT_REPLY_DAYS = 3;
const MESSAGES_PER_HOUR = 5;

export class ContactError extends Error {
  constructor(message: string, public errors: FieldErrors = {}, public status = 422) {
    super(message);
  }
}

const contactSchema = z.object({
  topic: z.enum(CONTACT_TOPICS, { message: 'Choose what your message is about.' }),
  name: z.string().trim().min(1, 'Enter your name.').max(120, 'Please keep your name under 120 characters.'),
  email: emailSchema,
  message: z.string().trim().min(10, 'Tell us a little more (at least 10 characters).').max(5000, 'Please keep it under 5,000 characters.'),
});

/**
 * Saves a message from the Contact page (FR-29). Bots fill the hidden "website" field, so those
 * messages are accepted silently and dropped. Sends the visitor a receipt, and a copy to
 * CONTACT_EMAIL when that is set.
 */
export async function createContactMessage(
  input: Record<string, unknown>,
  ctx: { user: PublicUser | null; ip: string; honeypot?: string },
) {
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) throw new ContactError('Please check the form.', fieldErrors(parsed.error));
  if (ctx.honeypot) return null;
  const v = parsed.data;
  const ipPrefix = shortenIp(ctx.ip);
  const limit = await hit(`contact:${ctx.user ? `u${ctx.user.id}` : ipPrefix ?? ctx.ip}`, MESSAGES_PER_HOUR, 3600_000);
  if (!limit.allowed) throw new ContactError('You have sent several messages in the last hour. Please try again later.', {}, 429);

  const [row] = await db.insert(contactMessages).values({
    topic: v.topic, name: v.name, email: v.email, message: v.message, userId: ctx.user?.id ?? null, ipPrefix,
  }).returning();
  await audit('contact.create', { actorId: ctx.user?.id ?? null, target: `contact:${row.id}`, details: { topic: v.topic } });

  await sendMail({
    to: v.email,
    subject: 'We received your message',
    text: `Hello ${v.name},\n\nThank you for writing to OpenArchive. A member of the team will reply to this address within ${CONTACT_REPLY_DAYS} working days.\n\nYour message:\n\n${v.message}\n\nOpenArchive`,
  });
  if (env.CONTACT_EMAIL) {
    await sendMail({
      to: env.CONTACT_EMAIL,
      subject: `[Contact] ${TOPIC_LABELS[v.topic]} from ${v.name}`,
      text: `${v.name} <${v.email}> wrote:\n\n${v.message}\n\nReply to them directly, then mark it handled: ${env.APP_URL}/admin/messages`,
    });
  }
  return row;
}

/** Inbox for administrators: new messages oldest first, or recently handled ones. */
export async function listContactMessages(view: 'new' | 'handled' = 'new') {
  const handler = sql<string | null>`(SELECT u.username FROM users u WHERE u.id = contact_messages.handled_by)`;
  const q = db.select({ message: contactMessages, handledByName: handler }).from(contactMessages)
    .where(eq(contactMessages.status, view));
  return view === 'new'
    ? q.orderBy(contactMessages.createdAt).limit(200)
    : q.orderBy(desc(contactMessages.handledAt)).limit(50);
}

export async function countNewMessages() {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(contactMessages).where(eq(contactMessages.status, 'new'));
  return row?.n ?? 0;
}

/** Marks a message as answered. Returns false when it does not exist or was already handled. */
export async function markMessageHandled(id: number, admin: PublicUser) {
  const [admins] = await db.select({ role: users.role }).from(users).where(eq(users.id, admin.id));
  if (admins?.role !== 'admin') throw new ContactError('Only administrators can do this.', {}, 403);
  const [row] = await db.update(contactMessages)
    .set({ status: 'handled', handledBy: admin.id, handledAt: new Date() })
    .where(and(eq(contactMessages.id, id), eq(contactMessages.status, 'new')))
    .returning({ id: contactMessages.id });
  if (!row) return false;
  await audit('contact.handle', { actorId: admin.id, target: `contact:${id}` });
  return true;
}
