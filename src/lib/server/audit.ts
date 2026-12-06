import 'server-only';
import { db, schema } from '@/db';

/** Writes an entry to the append-only audit log (NFR-15). */
export async function audit(action: string, opts: { actorId?: number | null; target?: string; details?: object } = {}) {
  await db.insert(schema.auditLog).values({
    action,
    actorId: opts.actorId ?? null,
    target: opts.target ?? null,
    details: opts.details ?? {},
  });
}
