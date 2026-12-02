# Hosting

```
Live site:  browser → Vercel (Mumbai): Next.js website → Fastify API ─┐
                                       /api/* ────────→ Fastify API ──┤
                                                                      ├→ Supabase Postgres (Mumbai)
Laptops:    browser → local website → local API ──────────────────────┘
```

Everyone shares one database. [vercel.json](../vercel.json) describes the Vercel side: the website and the API as two services in one project (a Vercel beta feature), deployed only from `main`.

## Set up Supabase (once)

1. Create a project in **South Asia (Mumbai)**.
2. **Turn the Data API off** (project settings). Canon doesn't use it, and it can serve tables to anyone with the public key. `9999_lock_down_supabase.sql` is a second lock, not a replacement.
3. Copy two connection strings from **Connect**:
   - **Session pooler** (port 5432): for laptops.
   - **Transaction pooler** (port 6543): for Vercel.
4. Download the SSL certificate from the database settings, for `DATABASE_CA_CERT`.

Never put a connection string in chat, an issue or a commit. It gives full access to all data.

## Set up Vercel (once, by the repo owner)

Import the repo with the root directory left at the repo root, then add these variables for **Production only**:

| Variable | Value |
|---|---|
| `DATABASE_URL` | Supabase's transaction pooler string |
| `DATABASE_CA_CERT` | The certificate's text. Without it, traffic is encrypted but the server's identity isn't checked |
| `DB_POOL_MAX` | `5` |
| `BETTER_AUTH_URL` | The site's address, e.g. `https://canon.vercel.app` |
| `BETTER_AUTH_SECRET` | A long random string, e.g. `openssl rand -base64 32` |
| `CRON_SECRET` | Another long random string |
| `RESEND_API_KEY`, `EMAIL_FROM` | Optional: password reset emails. Needs a domain verified in Resend |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional: Google sign-in |

Don't set `API_URL`: Vercel fills it in with the API's private address.

Vercel's Hobby plan is for non-commercial use only.

## Work on a laptop with the shared database

Set `DATABASE_URL` in `.env` to the session pooler string, then `pnpm dev` as usual. **You are now working on live data.** To try things safely, or to test a schema change, comment `DATABASE_URL` out (embedded database) or use a local Postgres.

With a hosted `DATABASE_URL`:

- Starting the API and `pnpm db:import` don't change the schema, and `pnpm db:setup` refuses without `--hosted`.
- `pnpm db:seed` and `pnpm db:reset` refuse to run.
- The `x-user-id` development header is off, so the mobile app is signed out.

## Schema changes

Add a new idempotent `backend/db/sql/NNNN_*.sql`. Merging to `main` applies it while the API builds, before the new code goes live, so the old code runs against the new schema for a moment: add things first, and remove them in a later PR.

## Background work

There is no process that runs all the time. Each write processes its own outbox events before the API answers. Once a day Vercel calls `/api/cron/outbox` for anything left over.

## Backups

`pnpm db:backup` saves the database to `.data/backups/` (needs PostgreSQL's command-line tools). Supabase's free plan has no downloadable backups, so run it regularly and before anything risky. The files contain emails and password hashes: keep them private, and never upload them from GitHub Actions, where anyone can download a public repo's artifacts.

## Known limits

- Rate limits are counted in each API instance's memory, so they're looser when Vercel runs several.
- The free Supabase plan can pause a project after about a week of low activity. Restore it from the dashboard. The daily job is there partly to prevent this.
- API docs (`/docs`) are only served in development.
