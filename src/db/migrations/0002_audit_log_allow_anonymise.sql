-- Keep the audit log append-only, but allow one change: when a user account is deleted, its
-- entries stay and only lose the link to the person (actor_id becomes NULL), for privacy (NFR-16).
CREATE OR REPLACE FUNCTION audit_log_no_change() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.actor_id IS NULL AND OLD.actor_id IS NOT NULL
     AND NEW.id = OLD.id AND NEW.action = OLD.action AND NEW.target IS NOT DISTINCT FROM OLD.target
     AND NEW.details = OLD.details AND NEW.created_at = OLD.created_at THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'audit_log is append-only';
END;
$$ LANGUAGE plpgsql;
