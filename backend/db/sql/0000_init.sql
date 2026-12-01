-- Initial schema. Safe to run more than once.
-- Keep in sync with src/schema.ts (or switch to drizzle-kit generated migrations).

CREATE EXTENSION IF NOT EXISTS pg_trgm;

DO $$ BEGIN
  CREATE TYPE media_type AS ENUM ('anime', 'manga', 'light_novel', 'game', 'movie', 'show', 'book', 'comic');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE progress_unit AS ENUM ('episode', 'chapter', 'volume', 'issue', 'hour', 'page', 'none');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE relation_kind AS ENUM ('adaptation', 'sequel', 'prequel', 'spin_off', 'side_story', 'remake', 'alternative');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE entry_status AS ENUM ('planned', 'in_progress', 'completed', 'paused', 'dropped');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  username text NOT NULL UNIQUE,
  display_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS franchises (
  id uuid PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS works (
  id uuid PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  type media_type NOT NULL,
  title text NOT NULL,
  synopsis text,
  release_year integer,
  progress_unit progress_unit NOT NULL,
  total_units integer,
  cover_url text,
  rating_sum bigint NOT NULL DEFAULT 0,
  rating_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS works_title_trgm ON works USING gin (title gin_trgm_ops);

CREATE TABLE IF NOT EXISTS franchise_works (
  franchise_id uuid NOT NULL REFERENCES franchises(id) ON DELETE CASCADE,
  work_id uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  PRIMARY KEY (franchise_id, work_id)
);
CREATE INDEX IF NOT EXISTS franchise_works_work ON franchise_works (work_id);

CREATE TABLE IF NOT EXISTS work_titles (
  id uuid PRIMARY KEY,
  work_id uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  title text NOT NULL,
  language text,
  is_primary boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS work_titles_work ON work_titles (work_id);
CREATE INDEX IF NOT EXISTS work_titles_title_trgm ON work_titles USING gin (title gin_trgm_ops);

CREATE TABLE IF NOT EXISTS external_ids (
  work_id uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  source text NOT NULL,
  external_id text NOT NULL,
  PRIMARY KEY (source, external_id)
);
CREATE INDEX IF NOT EXISTS external_ids_work ON external_ids (work_id);

CREATE TABLE IF NOT EXISTS work_relations (
  from_work_id uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  to_work_id uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  kind relation_kind NOT NULL,
  PRIMARY KEY (from_work_id, to_work_id, kind)
);
CREATE INDEX IF NOT EXISTS work_relations_to ON work_relations (to_work_id);

CREATE TABLE IF NOT EXISTS user_entries (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  work_id uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  status entry_status NOT NULL,
  rating smallint CHECK (rating BETWEEN 0 AND 100),
  progress integer NOT NULL DEFAULT 0,
  started_at date,
  finished_at date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, work_id)
);
CREATE INDEX IF NOT EXISTS user_entries_work ON user_entries (work_id);

-- The diary. Grows forever: partition by logged_on once it gets large.
CREATE TABLE IF NOT EXISTS log_events (
  id uuid PRIMARY KEY,
  entry_id uuid NOT NULL REFERENCES user_entries(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  work_id uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  logged_on date NOT NULL DEFAULT current_date,
  rating smallint CHECK (rating BETWEEN 0 AND 100),
  review text,
  contains_spoilers boolean NOT NULL DEFAULT false,
  is_rewatch boolean NOT NULL DEFAULT false,
  progress_delta integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS log_events_user_created ON log_events (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS log_events_work_created ON log_events (work_id, created_at DESC);

CREATE TABLE IF NOT EXISTS follows (
  follower_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  followee_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followee_id)
);
CREATE INDEX IF NOT EXISTS follows_followee ON follows (followee_id);

-- Transactional outbox: written in the same transaction as the change,
-- processed asynchronously (rating averages now; feeds, notifications, search later).
CREATE TABLE IF NOT EXISTS outbox_events (
  id uuid PRIMARY KEY,
  type text NOT NULL,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
CREATE INDEX IF NOT EXISTS outbox_events_pending ON outbox_events (created_at) WHERE processed_at IS NULL;
