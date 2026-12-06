/**
 * Database schema (SRS 9.2.4 logical data model), defined with Drizzle ORM.
 * Run `npm run db:generate` after changing this file to create a SQL migration.
 */
import { sql, type SQL } from 'drizzle-orm';
import {
  bigserial, bigint, char, customType, date, index, integer, jsonb, pgTable, primaryKey, smallint, text, timestamp,
  uniqueIndex, varchar,
} from 'drizzle-orm/pg-core';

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
    bio: varchar('bio', { length: 500 }),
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

/** Single-use links: email verification (24 h) and password reset (1 h) (FR-01, FR-02). */
export const userTokens = pgTable(
  'user_tokens',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
    purpose: text('purpose', { enum: ['verify_email', 'reset_password'] }).notNull(),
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
export const ITEM_STATUSES = ['pending', 'approved', 'rejected'] as const;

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
