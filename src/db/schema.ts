/**
 * Database schema (SRS 9.2.4 logical data model), defined with Drizzle ORM.
 * Run `npm run db:generate` after changing this file to create a SQL migration.
 */
import { sql, type SQL } from 'drizzle-orm';
import {
  bigserial, bigint, boolean, char, customType, date, index, integer, jsonb, pgTable, primaryKey, smallint, text, timestamp,
  uniqueIndex, varchar,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });
const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' });

export const users = pgTable(
  'users',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    username: varchar('username', { length: 30 }).notNull(),
    email: varchar('email', { length: 254 }).notNull(),
    passwordHash: text('password_hash').notNull(), // Argon2id (NFR-11)
    role: text('role', { enum: ['user', 'admin'] }).notNull().default('user'),
    status: text('status', { enum: ['unverified', 'active', 'suspended'] }).notNull().default('unverified'),
    displayName: varchar('display_name', { length: 60 }),
    suspendedAt: timestamp('suspended_at', { withTimezone: true }),
    suspendedReason: varchar('suspended_reason', { length: 500 }),
    bio: varchar('bio', { length: 500 }),
    // Profile picture (FR-04): a stored image, shared through the content-addressed store
    avatarSha256: char('avatar_sha256', { length: 64 }).references((): AnyPgColumn => resources.sha256, { onDelete: 'set null' }),
    // Two-step login (FR-05): the TOTP secret, encrypted with APP_SECRET; set but not enabled while being set up
    totpSecret: text('totp_secret'),
    totpEnabledAt: timestamp('totp_enabled_at', { withTimezone: true }),
    // Last accepted 30-second step, so a code cannot be used twice
    totpLastStep: bigint('totp_last_step', { mode: 'number' }),
    // SHA-256 hashes of the unused single-use recovery codes
    recoveryCodes: text('recovery_codes').array().notNull().default(sql`'{}'::text[]`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Case-insensitive uniqueness: "Maya" and "maya" are the same account name
    uniqueIndex('users_username_lower_idx').on(sql`lower(${t.username})`),
    uniqueIndex('users_email_lower_idx').on(sql`lower(${t.email})`),
  ],
);

/**
 * Server-side sessions. The cookie holds a random token; only its SHA-256 hash is stored,
 * so a database leak cannot be used to hijack sessions.
 */
export const sessions = pgTable(
  'sessions',
  {
    id: char('id', { length: 64 }).primaryKey(), // sha256(token)
    userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    userAgent: varchar('user_agent', { length: 300 }),
  },
  (t) => [index('sessions_user_idx').on(t.userId), index('sessions_expires_idx').on(t.expiresAt)],
);

/** Single-use links: email verification (24 h), password reset (1 h) and the code step of a two-step log-in (10 min) (FR-01, FR-02, FR-05). */
export const userTokens = pgTable(
  'user_tokens',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
    purpose: text('purpose', { enum: ['verify_email', 'reset_password', 'two_step_login'] }).notNull(),
    tokenHash: char('token_hash', { length: 64 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('user_tokens_user_idx').on(t.userId, t.purpose)],
);

/** Fixed-window rate-limit counters shared by every app instance (NFR-11). */
export const rateLimits = pgTable('rate_limits', {
  key: varchar('key', { length: 300 }).primaryKey(),
  count: integer('count').notNull().default(0),
  resetAt: timestamp('reset_at', { withTimezone: true }).notNull(),
});

/** Append-only log of admin and security-relevant actions (NFR-15). */
export const auditLog = pgTable(
  'audit_log',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    actorId: bigint('actor_id', { mode: 'number' }).references(() => users.id, { onDelete: 'set null' }),
    action: varchar('action', { length: 80 }).notNull(),
    target: varchar('target', { length: 200 }),
    details: jsonb('details').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('audit_log_created_idx').on(t.createdAt)],
);

export type User = typeof users.$inferSelect;

/* ------------------------------------------------------------------ Library */

export const ITEM_TYPES = ['texts', 'audio', 'video', 'images', 'software'] as const;
// 'removed': taken down after a report (FR-16, FR-17)
export const ITEM_STATUSES = ['pending', 'approved', 'rejected', 'removed'] as const;

/**
 * Content-addressed file store: each file is kept once under its SHA-256 hash, which is also
 * the fingerprint shown to users (FR-09). refcount counts the items that use the file.
 */
export const resources = pgTable('resources', {
  sha256: char('sha256', { length: 64 }).primaryKey(),
  mime: varchar('mime', { length: 100 }).notNull(),
  sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
  storagePath: text('storage_path').notNull(),
  refcount: integer('refcount').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Copies of stored files, used only when STORAGE_BACKUP=database: hosts without a permanent disk
 * lose STORAGE_DIR on every restart, so files are restored from here (see lib/server/storage.ts).
 */
export const fileBlobs = pgTable('file_blobs', {
  sha256: char('sha256', { length: 64 }).primaryKey(),
  data: bytea('data').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const items = pgTable(
  'items',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    slug: varchar('slug', { length: 80 }).notNull().unique(),
    ownerId: bigint('owner_id', { mode: 'number' }).references(() => users.id, { onDelete: 'set null' }),
    title: varchar('title', { length: 200 }).notNull(),
    creator: varchar('creator', { length: 200 }),
    description: text('description'),
    type: text('type', { enum: ITEM_TYPES }).notNull(),
    language: varchar('language', { length: 10 }).notNull().default('en'),
    year: smallint('year'),
    license: varchar('license', { length: 40 }).notNull(),
    tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
    status: text('status', { enum: ITEM_STATUSES }).notNull().default('pending'),
    rejectionReason: varchar('rejection_reason', { length: 500 }),
    sha256: char('sha256', { length: 64 }).notNull().references(() => resources.sha256),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    mime: varchar('mime', { length: 100 }).notNull(),
    originalFilename: varchar('original_filename', { length: 255 }),
    viewCount: integer('view_count').notNull().default(0),
    downloadCount: integer('download_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    // Weighted full-text index: title > creator, tags > description (FR-11)
    searchVector: tsvector('search_vector').generatedAlwaysAs(
      (): SQL => sql`setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
        setweight(to_tsvector('english', coalesce(creator, '')), 'B') ||
        setweight(to_tsvector('english', oa_tags_text(tags)), 'B') ||
        setweight(to_tsvector('english', coalesce(description, '')), 'C')`,
    ),
  },
  (t) => [
    index('items_search_idx').using('gin', t.searchVector),
    // Typo-tolerant matching on title and creator together (FR-13)
    index('items_title_creator_trgm_idx').using('gin', sql`(${t.title} || ' ' || coalesce(${t.creator}, '')) gin_trgm_ops`),
    index('items_status_published_idx').on(t.status, t.publishedAt),
    index('items_status_type_idx').on(t.status, t.type, t.publishedAt),
    index('items_status_views_idx').on(t.status, t.viewCount),
    index('items_owner_idx').on(t.ownerId),
    index('items_tags_idx').using('gin', t.tags),
  ],
);

/** Views and downloads per item per day, for "Trending this week" and statistics (FR-06, FR-27). */
export const itemDailyStats = pgTable(
  'item_daily_stats',
  {
    itemId: bigint('item_id', { mode: 'number' }).notNull().references(() => items.id, { onDelete: 'cascade' }),
    day: date('day', { mode: 'string' }).notNull().default(sql`current_date`),
    views: integer('views').notNull().default(0),
    downloads: integer('downloads').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.day] }), index('item_daily_stats_day_idx').on(t.day)],
);

export type Item = typeof items.$inferSelect;

// ---------- Web archive (FR-18 to FR-24) ----------

export const CAPTURE_STATUSES = ['queued', 'processing', 'done', 'failed'] as const;

/** One stored file of a snapshot, listed in its manifest (FR-19). */
export type ManifestEntry = { url: string; sha256: string; mime: string; size: number };

/** Archived copies of a web page at one moment (FR-19). */
export const snapshots = pgTable(
  'snapshots',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    // The address as submitted (normalised) and the lookup key shared by all its copies
    url: text('url').notNull(),
    urlKey: text('url_key').notNull(),
    host: varchar('host', { length: 253 }).notNull(),
    finalUrl: text('final_url').notNull(),
    capturedAt: timestamp('captured_at', { withTimezone: true }).notNull().defaultNow(),
    httpStatus: smallint('http_status').notNull(),
    title: varchar('title', { length: 300 }),
    htmlSha256: char('html_sha256', { length: 64 }).notNull().references(() => resources.sha256),
    screenshotSha256: char('screenshot_sha256', { length: 64 }).references(() => resources.sha256),
    // Visible text, for search and compare (FR-21); capped at 1 MB
    text: text('text').notNull().default(''),
    manifest: jsonb('manifest').$type<ManifestEntry[]>().notNull().default([]),
    totalBytes: bigint('total_bytes', { mode: 'number' }).notNull().default(0),
    capturedBy: bigint('captured_by', { mode: 'number' }).references(() => users.id, { onDelete: 'set null' }),
    hidden: boolean('hidden').notNull().default(false),
    hiddenReason: varchar('hidden_reason', { length: 500 }),
  },
  (t) => [
    index('snapshots_key_time_idx').on(t.urlKey, t.capturedAt),
    index('snapshots_host_idx').on(t.host),
    index('snapshots_time_idx').on(t.capturedAt),
  ],
);

/** Capture jobs, a small PostgreSQL-backed queue (FR-18). */
export const captures = pgTable(
  'captures',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    userId: bigint('user_id', { mode: 'number' }).references(() => users.id, { onDelete: 'set null' }),
    url: text('url').notNull(),
    urlKey: text('url_key').notNull(),
    status: text('status', { enum: CAPTURE_STATUSES }).notNull().default('queued'),
    error: varchar('error', { length: 500 }),
    attempts: smallint('attempts').notNull().default(0),
    runAfter: timestamp('run_after', { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    snapshotId: bigint('snapshot_id', { mode: 'number' }).references(() => snapshots.id, { onDelete: 'set null' }),
    // Set when the job was queued by a recapture schedule (FR-23)
    scheduleId: bigint('schedule_id', { mode: 'number' }).references((): AnyPgColumn => captureSchedules.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('captures_queue_idx').on(t.status, t.runAfter),
    index('captures_schedule_idx').on(t.scheduleId),
    index('captures_user_idx').on(t.userId, t.createdAt),
  ],
);

/** Sites whose owners asked not to be archived (FR-22). Matches the host and its subdomains. */
export const archiveExclusions = pgTable(
  'archive_exclusions',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    host: varchar('host', { length: 253 }).notNull(),
    reason: varchar('reason', { length: 500 }),
    createdBy: bigint('created_by', { mode: 'number' }).references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('archive_exclusions_host_idx').on(t.host)],
);

export type Snapshot = typeof snapshots.$inferSelect;
export type Capture = typeof captures.$inferSelect;

export const REPORT_REASONS = ['copyright', 'abuse', 'privacy', 'error', 'other'] as const;
export const REPORT_STATUSES = ['open', 'actioned', 'dismissed'] as const;

/**
 * Reports from visitors about a library item or an archived copy (FR-16), handled in the admin
 * queue (FR-17). Exactly one target is set. Only a shortened IP is kept (NFR-16).
 */
export const reports = pgTable(
  'reports',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    reference: varchar('reference', { length: 20 }).notNull(),
    itemId: bigint('item_id', { mode: 'number' }).references(() => items.id, { onDelete: 'set null' }),
    snapshotId: bigint('snapshot_id', { mode: 'number' }).references(() => snapshots.id, { onDelete: 'set null' }),
    // Kept so the report still makes sense if its target is deleted
    targetLabel: varchar('target_label', { length: 300 }).notNull(),
    reason: text('reason', { enum: REPORT_REASONS }).notNull(),
    details: text('details').notNull(),
    reporterName: varchar('reporter_name', { length: 120 }),
    reporterEmail: varchar('reporter_email', { length: 254 }),
    reporterId: bigint('reporter_id', { mode: 'number' }).references(() => users.id, { onDelete: 'set null' }),
    ipPrefix: varchar('ip_prefix', { length: 64 }),
    status: text('status', { enum: REPORT_STATUSES }).notNull().default('open'),
    resolution: varchar('resolution', { length: 1000 }),
    handledBy: bigint('handled_by', { mode: 'number' }).references(() => users.id, { onDelete: 'set null' }),
    handledAt: timestamp('handled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('reports_reference_idx').on(t.reference),
    index('reports_queue_idx').on(t.status, t.createdAt),
    index('reports_item_idx').on(t.itemId),
    index('reports_snapshot_idx').on(t.snapshotId),
  ],
);

export type Report = typeof reports.$inferSelect;

/** Items a member saved for later (FR-25). */
export const favorites = pgTable(
  'favorites',
  {
    userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
    itemId: bigint('item_id', { mode: 'number' }).notNull().references(() => items.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.itemId] }), index('favorites_item_idx').on(t.itemId)],
);

/**
 * private: only the owner. unlisted: anyone with the link (the slug is random). public: also
 * listed on /collections and in search engines (FR-25).
 */
export const COLLECTION_VISIBILITY = ['private', 'unlisted', 'public'] as const;

export const collections = pgTable(
  'collections',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    slug: varchar('slug', { length: 32 }).notNull(),
    ownerId: bigint('owner_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 100 }).notNull(),
    description: varchar('description', { length: 1000 }),
    visibility: text('visibility', { enum: COLLECTION_VISIBILITY }).notNull().default('private'),
    // Chosen by an administrator for the home page ("Featured collection")
    featuredAt: timestamp('featured_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('collections_slug_idx').on(t.slug),
    index('collections_owner_idx').on(t.ownerId, t.updatedAt),
    index('collections_public_idx').on(t.visibility, t.updatedAt),
  ],
);

export const collectionItems = pgTable(
  'collection_items',
  {
    collectionId: bigint('collection_id', { mode: 'number' }).notNull().references(() => collections.id, { onDelete: 'cascade' }),
    itemId: bigint('item_id', { mode: 'number' }).notNull().references(() => items.id, { onDelete: 'cascade' }),
    note: varchar('note', { length: 300 }),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.collectionId, t.itemId] }), index('collection_items_item_idx').on(t.itemId)],
);

export type Collection = typeof collections.$inferSelect;

/** Site-wide daily counters that have no table of their own, such as searches (FR-27). */
export const SITE_METRICS = ['search', 'api'] as const;
export const siteDailyStats = pgTable(
  'site_daily_stats',
  {
    day: date('day', { mode: 'string' }).notNull().default(sql`current_date`),
    metric: text('metric', { enum: SITE_METRICS }).notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.metric] })],
);

// ── Contact form (FR-29) ──────────────────────────────────────────────────────

export const CONTACT_TOPICS = ['general', 'help', 'accessibility', 'press', 'partnership'] as const;
export const CONTACT_STATUSES = ['new', 'handled'] as const;

export const contactMessages = pgTable(
  'contact_messages',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    topic: text('topic', { enum: CONTACT_TOPICS }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    email: varchar('email', { length: 254 }).notNull(),
    message: text('message').notNull(),
    userId: bigint('user_id', { mode: 'number' }).references(() => users.id, { onDelete: 'set null' }),
    ipPrefix: varchar('ip_prefix', { length: 64 }),
    status: text('status', { enum: CONTACT_STATUSES }).notNull().default('new'),
    handledBy: bigint('handled_by', { mode: 'number' }).references(() => users.id, { onDelete: 'set null' }),
    handledAt: timestamp('handled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('contact_messages_queue_idx').on(t.status, t.createdAt)],
);

export type ContactMessage = typeof contactMessages.$inferSelect;

// ── Scheduled recapture (FR-23) ───────────────────────────────────────────────

export const SCHEDULE_FREQUENCIES = ['daily', 'weekly', 'monthly'] as const;

export const captureSchedules = pgTable(
  'capture_schedules',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    urlKey: text('url_key').notNull(),
    frequency: text('frequency', { enum: SCHEDULE_FREQUENCIES }).notNull(),
    nextRunAt: timestamp('next_run_at', { withTimezone: true }).notNull(),
    lastRunAt: timestamp('last_run_at', { withTimezone: true }),
    // Counts failed runs in a row; the schedule pauses itself after a few
    failures: smallint('failures').notNull().default(0),
    pausedAt: timestamp('paused_at', { withTimezone: true }),
    pausedReason: varchar('paused_reason', { length: 300 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('capture_schedules_user_url_idx').on(t.userId, t.urlKey),
    index('capture_schedules_due_idx').on(t.nextRunAt).where(sql`paused_at IS NULL`),
  ],
);

export type CaptureSchedule = typeof captureSchedules.$inferSelect;

// ── Usability test (issue #10) ────────────────────────────────────────────────

export const STUDY_STATUSES = ['invited', 'active', 'finished'] as const;
export const STUDY_OUTCOMES = ['done', 'gave_up'] as const;

/**
 * One participant of the guided usability test. An administrator creates an invite link per
 * participant (labelled P1, P2, …); no name or email is stored. The participant gets a test
 * account for the last task, which is deleted when they finish.
 */
export const studySessions = pgTable(
  'study_sessions',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    label: varchar('label', { length: 10 }).notNull(),
    inviteHash: char('invite_hash', { length: 64 }).notNull(), // sha256 of the invite token
    tokenHash: char('token_hash', { length: 64 }), // sha256 of the participant's cookie, once started
    status: text('status', { enum: STUDY_STATUSES }).notNull().default('invited'),
    device: varchar('device', { length: 40 }),
    currentTask: smallint('current_task').notNull().default(1),
    // Set when a task is shown; cleared while the participant rates the finished task
    taskStartedAt: timestamp('task_started_at', { withTimezone: true }),
    testUserId: bigint('test_user_id', { mode: 'number' }).references(() => users.id, { onDelete: 'set null' }),
    testUsername: varchar('test_username', { length: 30 }),
    testPassword: varchar('test_password', { length: 40 }),
    sus: smallint('sus').array(),
    liked: varchar('liked', { length: 2000 }),
    confusing: varchar('confusing', { length: 2000 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [uniqueIndex('study_sessions_invite_idx').on(t.inviteHash), uniqueIndex('study_sessions_token_idx').on(t.tokenHash)],
);

export const studyTasks = pgTable(
  'study_tasks',
  {
    sessionId: bigint('session_id', { mode: 'number' }).notNull().references(() => studySessions.id, { onDelete: 'cascade' }),
    task: smallint('task').notNull(),
    outcome: text('outcome', { enum: STUDY_OUTCOMES }).notNull(),
    seconds: integer('seconds').notNull(),
    ease: smallint('ease'),
    // What the site could confirm on its own (task 2, 5 and 6); null when it cannot check
    confirmed: boolean('confirmed'),
    answer: varchar('answer', { length: 1000 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.sessionId, t.task] })],
);

export type StudySession = typeof studySessions.$inferSelect;
export type StudyTask = typeof studyTasks.$inferSelect;
