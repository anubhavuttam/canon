-- Supabase can serve every table in "public" through its own web API (the Data API) to anyone who has the
-- project's public "anon" key, including password hashes and sessions. Canon never uses that API and it
-- should be switched off in the dashboard. This is the second lock: row-level security with no policies
-- means those roles see nothing. The API connects as the tables' owner, which row-level security skips.
--
-- Runs last (9999) so tables added by earlier files are covered. Does nothing on a database without
-- Supabase's "anon" role.
DO $$
DECLARE
  t record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    RETURN;
  END IF;
  FOR t IN
    SELECT c.oid::regclass AS name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname IN ('public', 'staging') AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
  LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', t.name);
  END LOOP;
END $$;
