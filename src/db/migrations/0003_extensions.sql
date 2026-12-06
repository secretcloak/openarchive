-- Trigram matching for "did you mean" search that tolerates typos (FR-13)
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
-- Joins tag arrays into text for the search index (must be IMMUTABLE to use in a generated column)
CREATE OR REPLACE FUNCTION oa_tags_text(tags text[]) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  AS $$ SELECT coalesce(array_to_string(tags, ' '), '') $$;
