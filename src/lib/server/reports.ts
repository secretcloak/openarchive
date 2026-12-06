import 'server-only';
import { randomInt } from 'node:crypto';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/db';
import { REPORT_REASONS, type Report } from '@/db/schema';
import { archiveHref } from '@/lib/archive-url';
import { emailSchema, fieldErrors, type FieldErrors } from '@/lib/validation';
import { audit } from './audit';
import type { PublicUser } from './auth';
import { env } from './env';
import { hit } from './rate-limit';
import { sendMail } from './mailer';

const { reports, items, snapshots, users } = schema;

export type ReportReason = (typeof REPORT_REASONS)[number];

export const REASON_LABELS: Record<ReportReason, { label: string; hint: string }> = {
  copyright: { label: 'Copyright', hint: 'You own the rights and did not allow this to be shared.' },
  abuse: { label: 'Harmful or abusive', hint: 'Hate, harassment, violence, or other illegal content.' },
  privacy: { label: 'Private information', hint: 'It shows personal details such as an address or phone number.' },
  error: { label: 'Wrong details', hint: 'The title, creator, licence or file is wrong or broken.' },
  other: { label: 'Something else', hint: 'Tell us in the details below.' },
};

/** How quickly the team aims to handle a report (FR-17). */
export const RESPONSE_TARGET_HOURS = 48;
const REPORTS_PER_HOUR = 10;

export class ReportError extends Error {
  constructor(message: string, public errors: FieldErrors = {}, public status = 422) {
    super(message);
  }
}

// No 0/O, 1/I/L: easy to read out on the phone or type from a printout
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const randomGroup = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

/** A reference such as OA-7KQ2-M9XD. 40 bits of randomness, so it also works as a lookup key. */
export const newReference = () => `OA-${randomGroup()}-${randomGroup()}`;

/** Accepts what people type: lower case, spaces, missing dashes. */
export function normalizeReference(input: string): string | null {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^OA/, '');
  if (raw.length !== 8 || [...raw].some((c) => !ALPHABET.includes(c))) return null;
  return `OA-${raw.slice(0, 4)}-${raw.slice(4)}`;
}

/** Keeps only the network part of an address (NFR-16): /24 for IPv4, /48 for IPv6. */
export function shortenIp(ip: string): string | null {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return `${ip.split('.').slice(0, 3).join('.')}.0/24`;
  if (ip.includes(':')) {
    const groups = ip.split('::')[0].split(':').filter(Boolean).slice(0, 3);
    return `${groups.join(':')}::/48`;
  }
  return null;
}

const reportSchema = z
  .object({
    reason: z.enum(REPORT_REASONS, { message: 'Choose what the problem is.' }),
    details: z.string().trim().min(10, 'Tell us a little more (at least 10 characters).').max(4000, 'Please keep it under 4,000 characters.'),
    name: z.string().trim().max(120).optional().transform((v) => v || undefined),
    email: z.union([z.literal(''), emailSchema]).optional().transform((v) => v || undefined),
    goodFaith: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.reason !== 'copyright') return;
    if (!v.name) ctx.addIssue({ code: 'custom', path: ['name'], message: 'Copyright reports need the rights holder’s name.' });
    if (!v.email) ctx.addIssue({ code: 'custom', path: ['email'], message: 'Copyright reports need an email address so we can reply.' });
    if (!v.goodFaith) ctx.addIssue({ code: 'custom', path: ['goodFaith'], message: 'Please confirm the statement.' });
  });

export type ReportTarget =
  | { kind: 'item'; id: number; label: string; href: string }
  | { kind: 'snapshot'; id: number; label: string; href: string };

/** Finds what is being reported. Only public items and visible copies can be reported. */
export async function findTarget(q: { item?: string; snapshot?: string }): Promise<ReportTarget | null> {
  if (q.item) {
    const [row] = await db.select({ id: items.id, slug: items.slug, title: items.title }).from(items)
      .where(and(eq(items.slug, q.item), eq(items.status, 'approved'))).limit(1);
    return row ? { kind: 'item', id: row.id, label: row.title, href: `/items/${row.slug}` } : null;
  }
  const id = Number(q.snapshot);
  if (Number.isSafeInteger(id) && id > 0) {
    const [row] = await db.select({ id: snapshots.id, url: snapshots.url, title: snapshots.title, capturedAt: snapshots.capturedAt })
      .from(snapshots).where(and(eq(snapshots.id, id), eq(snapshots.hidden, false))).limit(1);
    if (!row) return null;
    const when = row.capturedAt.toISOString().slice(0, 10);
    return { kind: 'snapshot', id: row.id, label: `${row.title || row.url} (archived ${when})`, href: archiveHref(row.capturedAt, row.url) };
  }
  return null;
}

/** Records a report and emails the reference to the reporter (FR-16). */
export async function createReport(
  target: ReportTarget,
  input: Record<string, unknown>,
  ctx: { user: PublicUser | null; ip: string },
) {
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) throw new ReportError('Please check the form.', fieldErrors(parsed.error));
  const v = parsed.data;
  const ipPrefix = shortenIp(ctx.ip);
  const limit = await hit(`report:${ctx.user ? `u${ctx.user.id}` : ipPrefix ?? ctx.ip}`, REPORTS_PER_HOUR, 3600_000);
  if (!limit.allowed) throw new ReportError('You have sent a lot of reports in the last hour. Please try again later.', {}, 429);

  const email = v.email ?? ctx.user?.email;
  let row: Report | undefined;
  for (let attempt = 0; !row && attempt < 5; attempt++) {
    [row] = await db.insert(reports).values({
      reference: newReference(),
      itemId: target.kind === 'item' ? target.id : null,
      snapshotId: target.kind === 'snapshot' ? target.id : null,
      targetLabel: target.label.slice(0, 300),
      reason: v.reason,
      details: v.details,
      reporterName: v.name ?? null,
      reporterEmail: email ?? null,
      reporterId: ctx.user?.id ?? null,
      ipPrefix,
    }).onConflictDoNothing().returning();
  }
  if (!row) throw new Error('Could not create a unique report reference');
  await audit('report.create', { actorId: ctx.user?.id ?? null, target: `report:${row.id}`, details: { reference: row.reference, reason: v.reason, on: `${target.kind}:${target.id}` } });

  if (email) {
    await sendMail({
      to: email,
      subject: `We received your report ${row.reference}`,
      text: `Thank you for your report about “${target.label}”.\n\nYour reference number is ${row.reference}. We aim to look at every report within ${RESPONSE_TARGET_HOURS} hours and will email you when it has been handled.\n\nCheck its status at any time: ${env.APP_URL}/report/status?ref=${row.reference}\n\nOpenArchive`,
    });
  }
  return row;
}

/** What a reporter can see with their reference: status only, never other people's details. */
export async function reportStatus(reference: string) {
  const ref = normalizeReference(reference);
  if (!ref) return null;
  const [row] = await db.select({
    reference: reports.reference, status: reports.status, reason: reports.reason, targetLabel: reports.targetLabel,
    createdAt: reports.createdAt, handledAt: reports.handledAt, resolution: reports.resolution,
  }).from(reports).where(eq(reports.reference, ref)).limit(1);
  return row ?? null;
}

export type QueueFilter = 'open' | 'closed';

/** Admin queue: open reports oldest first, so the 48-hour target is easy to keep (FR-17). */
export async function listReports(filter: QueueFilter = 'open', limit = 100) {
  const open = filter === 'open';
  return db
    .select({
      report: reports,
      itemSlug: items.slug, itemStatus: items.status,
      snapshotUrl: snapshots.url, snapshotCapturedAt: snapshots.capturedAt, snapshotHidden: snapshots.hidden,
      handledByName: users.username,
      sameTarget: sql<number>`(SELECT count(*)::int FROM reports r2 WHERE r2.status = 'open' AND r2.id <> ${reports.id}
        AND (r2.item_id = ${reports.itemId} OR r2.snapshot_id = ${reports.snapshotId}))`,
    })
    .from(reports)
    .leftJoin(items, eq(items.id, reports.itemId))
    .leftJoin(snapshots, eq(snapshots.id, reports.snapshotId))
    .leftJoin(users, eq(users.id, reports.handledBy))
    .where(open ? eq(reports.status, 'open') : inArray(reports.status, ['actioned', 'dismissed']))
    .orderBy(open ? asc(reports.createdAt) : desc(reports.handledAt))
    .limit(limit);
}

export async function countOpenReports() {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(reports).where(eq(reports.status, 'open'));
  return n;
}

const resolutionSchema = z.string().trim().min(5, 'Write a short note for the reporter (at least 5 characters).').max(1000);

/**
 * Handles a report (FR-17). "takedown" removes the item or hides the archived copy and closes
 * every open report about it; "dismiss" closes only this one. Reporters are told by email, and
 * the uploader is told when their item is taken down. Every step is in the audit log.
 */
export async function resolveReport(id: number, admin: PublicUser, decision: 'takedown' | 'dismiss', rawNote: string) {
  if (admin.role !== 'admin') throw new ReportError('Only administrators can handle reports.', {}, 403);
  const note = resolutionSchema.safeParse(rawNote);
  if (!note.success) throw new ReportError('Please check the form.', { note: note.error.issues[0].message });

  const result = await db.transaction(async (tx) => {
    const [report] = await tx.select().from(reports).where(eq(reports.id, id)).for('update').limit(1);
    if (!report) return null;
    if (report.status !== 'open') throw new ReportError('This report was already handled.', {}, 409);

    let closed: Report[] = [];
    let owner: { email: string; title: string } | null = null;
    const set = { resolution: note.data, handledBy: admin.id, handledAt: new Date() };

    if (decision === 'dismiss') {
      closed = await tx.update(reports).set({ ...set, status: 'dismissed' }).where(eq(reports.id, id)).returning();
    } else {
      if (report.itemId) {
        const [item] = await tx.update(items).set({ status: 'removed', rejectionReason: note.data.slice(0, 500), updatedAt: new Date() })
          .where(eq(items.id, report.itemId)).returning({ ownerId: items.ownerId, title: items.title });
        if (item?.ownerId) {
          const [u] = await tx.select({ email: users.email }).from(users).where(eq(users.id, item.ownerId)).limit(1);
          if (u) owner = { email: u.email, title: item.title };
        }
      } else if (report.snapshotId) {
        await tx.update(snapshots).set({ hidden: true, hiddenReason: `Report ${report.reference}: ${note.data}`.slice(0, 500) })
          .where(eq(snapshots.id, report.snapshotId));
      }
      const sameTarget = report.itemId ? eq(reports.itemId, report.itemId) : report.snapshotId ? eq(reports.snapshotId, report.snapshotId) : eq(reports.id, id);
      closed = await tx.update(reports).set({ ...set, status: 'actioned' }).where(and(eq(reports.status, 'open'), sameTarget)).returning();
    }
    return { report, closed, owner };
  });
  if (!result) return null;

  const { report, closed, owner } = result;
  await audit(decision === 'takedown' ? 'report.takedown' : 'report.dismiss', {
    actorId: admin.id,
    target: report.itemId ? `item:${report.itemId}` : report.snapshotId ? `snapshot:${report.snapshotId}` : `report:${report.id}`,
    details: { references: closed.map((r) => r.reference), note: note.data },
  });

  for (const r of closed) {
    if (!r.reporterEmail) continue;
    await sendMail({
      to: r.reporterEmail,
      subject: `Your report ${r.reference} has been handled`,
      text: `Thank you for your report about “${r.targetLabel}”.\n\n${decision === 'takedown' ? 'We have removed it from public view.' : 'We looked at it and decided to keep it online.'}\n\nNote from our team: ${note.data}\n\nReference: ${r.reference}\n\nOpenArchive`,
    });
  }
  if (owner) {
    await sendMail({
      to: owner.email,
      subject: `Your upload “${owner.title}” was taken down`,
      text: `Your upload “${owner.title}” was taken down after a report and is no longer public.\n\nReason: ${note.data}\n\nIf you think this is a mistake, reply to this email with the reference ${report.reference}.\n\nOpenArchive`,
    });
  }
  return { status: decision === 'takedown' ? 'actioned' as const : 'dismissed' as const, closed: closed.length };
}
