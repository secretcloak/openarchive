-- OpenArchive initial schema (SRS 9.2.4 logical data model)
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE users (
  id             BIGSERIAL PRIMARY KEY,
  username       CITEXT NOT NULL UNIQUE,
  email          CITEXT NOT NULL UNIQUE,
  password_hash  TEXT NOT NULL,                    -- Argon2id (NFR-11)
  role           TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  status         TEXT NOT NULL DEFAULT 'unverified' CHECK (status IN ('unverified', 'active', 'suspended')),
  display_name   TEXT,
  bio            TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Content-addressed blob store: files are stored under their SHA-256 hash
CREATE TABLE resources (
  sha256        CHAR(64) PRIMARY KEY,
  mime          TEXT NOT NULL,
  size_bytes    BIGINT NOT NULL CHECK (size_bytes >= 0),
  storage_path  TEXT NOT NULL,
  refcount      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE items (
  id              BIGSERIAL PRIMARY KEY,
  slug            TEXT NOT NULL UNIQUE,
  owner_id        BIGINT REFERENCES users(id) ON DELETE SET NULL,
  title           TEXT NOT NULL,
  creator         TEXT,
  description     TEXT,
  type            TEXT NOT NULL CHECK (type IN ('texts', 'audio', 'video', 'images', 'software')),
  language        TEXT,
  year            INTEGER,
  license         TEXT NOT NULL,
  tags            TEXT[] NOT NULL DEFAULT '{}',
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT,
  sha256          CHAR(64) REFERENCES resources(sha256),
  size_bytes      BIGINT,
  view_count      INTEGER NOT NULL DEFAULT 0,
  download_count  INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  search_vector   TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(creator, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'C')
  ) STORED
);
CREATE INDEX items_search_idx ON items USING GIN (search_vector);
CREATE INDEX items_title_trgm_idx ON items USING GIN (title gin_trgm_ops);
CREATE INDEX items_type_status_idx ON items (type, status, created_at DESC);
CREATE INDEX items_owner_idx ON items (owner_id);

CREATE TABLE collections (
  id          BIGSERIAL PRIMARY KEY,
  owner_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  is_public   BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE collection_items (
  collection_id BIGINT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  item_id       BIGINT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  PRIMARY KEY (collection_id, item_id)
);
CREATE TABLE favorites (
  user_id  BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id  BIGINT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, item_id)
);

CREATE TABLE capture_jobs (
  id            BIGSERIAL PRIMARY KEY,
  user_id       BIGINT REFERENCES users(id) ON DELETE SET NULL,
  url           TEXT NOT NULL,
  state         TEXT NOT NULL DEFAULT 'queued' CHECK (state IN ('queued', 'processing', 'done', 'failed')),
  attempts      INTEGER NOT NULL DEFAULT 0,
  error         TEXT,
  requested_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at   TIMESTAMPTZ
);
CREATE INDEX capture_jobs_user_idx ON capture_jobs (user_id, requested_at DESC);

CREATE TABLE snapshots (
  id           BIGSERIAL PRIMARY KEY,
  job_id       BIGINT REFERENCES capture_jobs(id) ON DELETE SET NULL,
  url          TEXT NOT NULL,
  captured_at  TIMESTAMPTZ NOT NULL,
  http_status  INTEGER,
  text_hash    CHAR(64),
  text_content TEXT,
  manifest     JSONB NOT NULL DEFAULT '{}',
  visibility   TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'excluded'))
);
CREATE INDEX snapshots_url_idx ON snapshots (url, captured_at DESC);

CREATE TABLE snapshot_resources (
  snapshot_id BIGINT NOT NULL REFERENCES snapshots(id) ON DELETE CASCADE,
  sha256      CHAR(64) NOT NULL REFERENCES resources(sha256),
  url         TEXT NOT NULL,
  PRIMARY KEY (snapshot_id, url)
);

CREATE TABLE reports (
  id           BIGSERIAL PRIMARY KEY,
  reference    TEXT NOT NULL UNIQUE,
  item_id      BIGINT REFERENCES items(id) ON DELETE SET NULL,
  snapshot_id  BIGINT REFERENCES snapshots(id) ON DELETE SET NULL,
  reason       TEXT NOT NULL CHECK (reason IN ('copyright', 'abuse', 'error')),
  details      TEXT,
  contact_email TEXT,
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at    TIMESTAMPTZ
);

-- Append-only audit log for admin actions (NFR-15)
CREATE TABLE audit_log (
  id         BIGSERIAL PRIMARY KEY,
  actor_id   BIGINT REFERENCES users(id) ON DELETE SET NULL,
  action     TEXT NOT NULL,
  target     TEXT,
  details    JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE FUNCTION audit_log_no_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_no_change();
