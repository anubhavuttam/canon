-- Catalogue imports from data-engineering/. The pipeline's checked bundle is staged first, then
-- promoted into the product tables in one transaction (src/catalogue.ts). Safe to run more than once.
-- Keep in sync with src/schema.ts.

CREATE SCHEMA IF NOT EXISTS staging;

-- One row per pipeline run: the whole checked bundle, its report, and what promotion changed.
-- Any load can be traced back to its run (catalogue_sources.run_id points here).
CREATE TABLE IF NOT EXISTS staging.catalogue_runs (
  run_id text PRIMARY KEY,
  generated_at timestamptz NOT NULL,
  bundle jsonb NOT NULL,
  report jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'staged',  -- 'staged' | 'promoted'
  result jsonb,
  staged_at timestamptz NOT NULL DEFAULT now(),
  promoted_at timestamptz
);

-- Where each imported work or franchise came from: source, ID, licence, fetch time and which fields.
-- Lets any source be removed or relicensed later.
CREATE TABLE IF NOT EXISTS catalogue_sources (
  entity text NOT NULL,          -- 'work' | 'franchise'
  entity_id uuid NOT NULL,
  source text NOT NULL,          -- 'wikidata' | 'tvmaze' | 'openlibrary' | 'wikipedia' | 'tmdb' | 'igdb'
  source_id text NOT NULL,
  licence text NOT NULL,
  fields jsonb NOT NULL DEFAULT '[]',
  fetched_at timestamptz NOT NULL,
  run_id text NOT NULL,
  PRIMARY KEY (entity, entity_id, source, source_id)
);
CREATE INDEX IF NOT EXISTS catalogue_sources_source ON catalogue_sources (source, source_id);
CREATE INDEX IF NOT EXISTS catalogue_sources_run ON catalogue_sources (run_id);
