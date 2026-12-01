-- Real sign-in (Better Auth): email + password, Google, sessions stored in Postgres.
-- Better Auth's "user" is our users table; it also needs session, account and verification.
-- Safe to run more than once.

ALTER TABLE users ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS image text;
-- Username as typed ("MaraReads"); username itself is stored lowercase.
ALTER TABLE users ADD COLUMN IF NOT EXISTS display_username text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Every account made through sign-up has an email. It stays nullable only for people created
-- before sign-in existed (sample data), who have no way to sign in.
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (email);
UPDATE users SET display_username = username WHERE display_username IS NULL;

CREATE TABLE IF NOT EXISTS auth_sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_sessions_user ON auth_sessions (user_id);

-- One row per way of signing in: "credential" (password hash) or a provider such as "google".
CREATE TABLE IF NOT EXISTS auth_accounts (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id text NOT NULL,
  provider_id text NOT NULL,
  access_token text,
  refresh_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  id_token text,
  password text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_id, account_id)
);
CREATE INDEX IF NOT EXISTS auth_accounts_user ON auth_accounts (user_id);

-- Short-lived tokens: password reset links, email verification, OAuth state.
CREATE TABLE IF NOT EXISTS auth_verifications (
  id uuid PRIMARY KEY,
  identifier text NOT NULL,
  value text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_verifications_identifier ON auth_verifications (identifier);
