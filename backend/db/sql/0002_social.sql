-- Profiles, richer logging, likes, comments, lists, favourites and editorial franchise content.
-- Safe to run more than once. Keep in sync with src/schema.ts.

-- Profiles. rating_scale and spoiler_safe are private settings; the rest is public.
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_color text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS rating_scale text NOT NULL DEFAULT 'stars5';
DO $$ BEGIN
  ALTER TABLE users ADD CONSTRAINT users_rating_scale CHECK (rating_scale IN ('stars5', 'ten', 'hundred'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS users_username_trgm ON users USING gin (username gin_trgm_ops);

-- Logging extras: platform for games, "100% complete" on top of completed.
ALTER TABLE user_entries ADD COLUMN IF NOT EXISTS platform text;
ALTER TABLE user_entries ADD COLUMN IF NOT EXISTS full_completion boolean NOT NULL DEFAULT false;

-- The diary records the state after each log, so stats and the feed can describe it
-- ("Episode 5", "Chapters 112–115", "Finished") without replaying history.
ALTER TABLE log_events ADD COLUMN IF NOT EXISTS status entry_status;
ALTER TABLE log_events ADD COLUMN IF NOT EXISTS progress integer;
ALTER TABLE log_events ADD COLUMN IF NOT EXISTS platform text;
-- false = private diary entry: never shown in anyone else's feed.
ALTER TABLE log_events ADD COLUMN IF NOT EXISTS shared boolean NOT NULL DEFAULT true;
CREATE INDEX IF NOT EXISTS log_events_user_logged ON log_events (user_id, logged_on);

CREATE TABLE IF NOT EXISTS log_likes (
  log_event_id uuid NOT NULL REFERENCES log_events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (log_event_id, user_id)
);

CREATE TABLE IF NOT EXISTS log_comments (
  id uuid PRIMARY KEY,
  log_event_id uuid NOT NULL REFERENCES log_events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS log_comments_event ON log_comments (log_event_id, created_at);

-- Favourite four, shown on the profile.
CREATE TABLE IF NOT EXISTS user_favourites (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 0 AND 3),
  work_id uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, position)
);

CREATE TABLE IF NOT EXISTS lists (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lists_user ON lists (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS list_items (
  list_id uuid NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  work_id uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  position integer NOT NULL,
  PRIMARY KEY (list_id, work_id)
);
CREATE INDEX IF NOT EXISTS list_items_work ON list_items (work_id);

-- Editorial franchise content, written by editors (shown on the franchise page).
ALTER TABLE franchises ADD COLUMN IF NOT EXISTS tagline text;
ALTER TABLE franchises ADD COLUMN IF NOT EXISTS created_by text;
-- [{ "icon": "two-ways" | "half" | "prequel" | "info", "title": "...", "text": "..." }]
ALTER TABLE franchises ADD COLUMN IF NOT EXISTS highlights jsonb NOT NULL DEFAULT '[]';
-- ["Graphic violence and gore", ...]
ALTER TABLE franchises ADD COLUMN IF NOT EXISTS content_notes jsonb NOT NULL DEFAULT '[]';
-- { "intro": "...", "rows": [{ "label": "...", "segments": [{ "label", "size", "tone" }] }], "callout": "..." }
ALTER TABLE franchises ADD COLUMN IF NOT EXISTS adaptation_map jsonb;
CREATE INDEX IF NOT EXISTS franchises_name_trgm ON franchises USING gin (name gin_trgm_ops);

-- Diary rows written before status/progress were recorded: fill them from the entry as it is now.
UPDATE log_events le
SET status = e.status, progress = e.progress, platform = coalesce(le.platform, e.platform)
FROM user_entries e
WHERE le.entry_id = e.id AND le.status IS NULL;
