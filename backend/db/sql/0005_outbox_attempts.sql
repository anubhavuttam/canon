-- An event whose handler keeps failing is set aside instead of blocking the ones after it (see outbox.ts).
ALTER TABLE outbox_events ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;
ALTER TABLE outbox_events ADD COLUMN IF NOT EXISTS last_error text;
