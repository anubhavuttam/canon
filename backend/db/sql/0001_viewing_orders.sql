-- Phase 1: release dates, viewing orders (release + chronological), franchise follows,
-- editor roles and spoiler-safe mode. Safe to run more than once.
-- Keep in sync with src/schema.ts.

DO $$ BEGIN
  CREATE TYPE date_precision AS ENUM ('day', 'month', 'year');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE order_kind AS ENUM ('release', 'chronological');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE order_status AS ENUM ('draft', 'published', 'hidden');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('member', 'editor', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- First release anywhere. Many sources only know the month or year, so the precision is
-- stored too: a year-only date is saved as YYYY-01-01 with precision 'year' and flagged for editors.
ALTER TABLE works ADD COLUMN IF NOT EXISTS release_date date;
ALTER TABLE works ADD COLUMN IF NOT EXISTS release_date_precision date_precision;

ALTER TABLE users ADD COLUMN IF NOT EXISTS role user_role NOT NULL DEFAULT 'member';
-- Spoiler-safe mode: synopses of works after the user's current one stay hidden until tapped.
ALTER TABLE users ADD COLUMN IF NOT EXISTS spoiler_safe boolean NOT NULL DEFAULT true;

-- One order per (franchise, slug). Phase 1 slugs: 'release' (generated) and 'chronological'
-- (drafted from a source, live only after an editor publishes it).
CREATE TABLE IF NOT EXISTS viewing_orders (
  id uuid PRIMARY KEY,
  franchise_id uuid NOT NULL REFERENCES franchises(id) ON DELETE CASCADE,
  slug text NOT NULL,
  kind order_kind NOT NULL,
  status order_status NOT NULL DEFAULT 'draft',
  title text NOT NULL,
  -- Where the order came from, shown on the page: "Release dates", "Wikipedia: … timeline", "Canon editors".
  source text NOT NULL,
  source_url text,
  revision integer NOT NULL DEFAULT 1,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (franchise_id, slug)
);

-- Phase 1 steps are whole works. Phase 2 adds choices and ranges (episodes 1–12).
CREATE TABLE IF NOT EXISTS viewing_order_steps (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES viewing_orders(id) ON DELETE CASCADE,
  position integer NOT NULL,
  work_id uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  note text,
  note_spoiler boolean NOT NULL DEFAULT false,
  -- Which source placed this step (e.g. 'release_date', 'wikidata', 'wikipedia', 'editor').
  placed_by text NOT NULL,
  UNIQUE (order_id, position),
  UNIQUE (order_id, work_id)
);
CREATE INDEX IF NOT EXISTS viewing_order_steps_work ON viewing_order_steps (work_id);

-- A full snapshot per editor change: history and rollback.
CREATE TABLE IF NOT EXISTS viewing_order_revisions (
  order_id uuid NOT NULL REFERENCES viewing_orders(id) ON DELETE CASCADE,
  revision integer NOT NULL,
  snapshot jsonb NOT NULL,
  author_id uuid REFERENCES users(id) ON DELETE SET NULL,
  summary text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (order_id, revision)
);

-- Franchises a user follows (drives "Up next"). preferred_order NULL = the default
-- (chronological when published, release otherwise).
CREATE TABLE IF NOT EXISTS franchise_follows (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  franchise_id uuid NOT NULL REFERENCES franchises(id) ON DELETE CASCADE,
  preferred_order order_kind,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, franchise_id)
);
CREATE INDEX IF NOT EXISTS franchise_follows_franchise ON franchise_follows (franchise_id);

-- Every editor change to catalogue data (release dates, same-day order…), for history and rollback.
CREATE TABLE IF NOT EXISTS catalogue_revisions (
  id uuid PRIMARY KEY,
  entity text NOT NULL,          -- 'work' | 'franchise_work'
  entity_id text NOT NULL,
  before jsonb NOT NULL,
  after jsonb NOT NULL,
  author_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS catalogue_revisions_entity ON catalogue_revisions (entity, entity_id, created_at DESC);
