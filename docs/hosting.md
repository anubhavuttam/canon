# Hosting

```
Live site:  browser → Vercel (Mumbai): website + API ──→ Supabase "canon"      (live data)
Laptops:    browser → local website → local API ───────→ Supabase "canon-dev"  (shared dev data)
```

Two free Supabase projects, both in Mumbai and both on Anubhav's Supabase account (moved there from Ayush's on 6 December 2026). The live site has one to itself; our laptops share the other, so we all see the same data without unmerged code touching real users' data. [vercel.json](../vercel.json) describes the Vercel side: the website and the API as two services in one project (a Vercel beta feature), deployed only from `main`.

## Set up Supabase (once)

Do this for both projects, `canon` and `canon-dev` (the free plan allows two):

1. Create the project in **South Asia (Mumbai)**.
2. **Turn the Data API off** (project settings). Canon doesn't use it, and it can serve tables to anyone with the public key. `9999_lock_down_supabase.sql` is a second lock, not a replacement.
3. Copy the connection string from **Connect**. If the password has special characters, percent-encode them (`@` is `%40`, `#` is `%23`).
   - **Transaction pooler** (port 6543) of `canon`: for Vercel.
   - **Session pooler** (port 5432) of `canon-dev`: for laptops.
   - **Session pooler** (port 5432) of `canon`: only for whoever runs imports and backups.
4. Download the SSL certificate (Project Settings → Database → SSL Configuration), for `DATABASE_CA_CERT`. It's the same file for every Supabase project. On a laptop, keep it at `.data/certs/supabase-ca.crt` (git-ignored).

Never put a connection string in chat, an issue or a commit. It gives full access to all data.

## Set up Vercel (once, by the repo owner)

Import the repo with the root directory left at the repo root, then add these variables for **Production only**:

| Variable | Value |
|---|---|
| `DATABASE_URL` | The transaction pooler string of `canon` |
| `DATABASE_CA_CERT` | The certificate's text. Required: without it nothing checks that the server really is Supabase, so the API refuses to start |
| `DB_POOL_MAX` | `5` |
| `BETTER_AUTH_URL` | The site's address, e.g. `https://canon.vercel.app` |
| `BETTER_AUTH_SECRET` | A long random string, e.g. `openssl rand -base64 32` |
| `CRON_SECRET` | Another long random string |
| `INTERNAL_API_KEY` | Another long random string. Lets the API tell the website's own calls from visitors', so they don't share one rate limit |
| `RESEND_API_KEY`, `EMAIL_FROM` | Optional: password reset emails. Needs a domain verified in Resend |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional: Google sign-in |
| `SENTRY_DSN` | Optional: the DSN of the API's Sentry project. Server errors (5xx) are reported, scrubbed of personal data |
| `NEXT_PUBLIC_SENTRY_DSN` | Optional: the DSN of the website's Sentry project, for browser and server errors. Read at build time, so redeploy after setting it |

Don't set `API_URL`: Vercel fills it in with the API's private address.

Vercel's Hobby plan is for non-commercial use only.

## Work on a laptop

Set `DATABASE_URL` in `.env` to the session pooler string of `canon-dev`, and `DATABASE_CA_CERT` to the certificate's full path (for example `E:/canon/canon/.data/certs/supabase-ca.crt`: the `pnpm db:*` commands run from `backend/db`, so a relative path points at the wrong folder). Then `pnpm dev` as usual. To work offline or try something risky, comment it out (embedded database) or use a local Postgres.

With any hosted `DATABASE_URL`:

- Each laptop opens at most 2 connections, because the free pooler allows 15.
- Starting the API and `pnpm db:import` don't change the schema, and `pnpm db:setup` refuses without `--hosted`.
- `pnpm db:seed` and `pnpm db:reset` refuse to run.
- The `x-user-id` development header is off, so the mobile app is signed out.

**The live database, only on purpose.** Keep its session pooler string and the certificate path in `.env.live` (git-ignored), never in `.env`, and point one command at it from an up-to-date `main`:

```powershell
$env:ENV_FILE = ".env.live"; pnpm db:backup; Remove-Item Env:ENV_FILE
```

The same works for `pnpm db:import`.

## Schema changes

Add a new idempotent `backend/db/sql/NNNN_*.sql`. Merging to `main` applies it while the API builds, before the new code goes live, so the old code runs against the new schema for a moment: add things first, and remove them in a later PR. The schema can also change even if the website's build then fails.

Deploys only update the live database. After merging a schema change, someone runs `pnpm db:setup --hosted` from an up-to-date `main` with `canon-dev` in `.env`. Test the change on the embedded database first.

## Background work

There is no process that runs all the time. Each write processes its own outbox events before the API answers. Once a day Vercel calls `/api/cron/outbox` for anything left over.

An event that keeps failing is set aside after 10 tries, so it can't block the others, and the daily job tries it again. The job's answer says how many are still `failing`; `outbox_events.last_error` says why.

## Backups

`pnpm db:backup` (with `ENV_FILE`, above, for the live database) saves the database to `.data/backups/` (needs PostgreSQL's command-line tools). Supabase's free plan has no downloadable backups, so run it regularly and before anything risky. The files contain emails and password hashes: keep them private, and never upload them from GitHub Actions, where anyone can download a public repo's artifacts.

## Known limits

- Rate limits are counted in each API instance's memory, so they're looser when Vercel runs several.
- The free Supabase plan can pause a project after about a week of low activity. Restore it from the dashboard. The daily job helps keep the live one awake; `canon-dev` has no such job, so expect to restore it after a quiet week.
- API docs (`/docs`) are only served in development.
