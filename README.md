# canon

Log and rate every version of the stories you love — games, shows, films, anime, manga, light novels, comics and books — connected as franchises.

## What's in here

```
canon/
├── frontend/
│   ├── web/              Next.js website (server-rendered, so franchise pages are indexable)
│   └── mobile/           Expo (React Native) app for iOS and Android
├── backend/
│   ├── api/              Fastify REST API (TypeScript) · OpenAPI docs at /docs
│   ├── worker/           Outbox worker (rating totals, order rebuilds)
│   └── db/               Postgres schema (Drizzle), setup SQL, outbox, seed data
├── shared/
│   └── core/             Shared types, media vocabulary, rating helpers, typed API client
├── data-engineering/     Python pipeline: extract → clean → match → quality gate → staging
├── docs/                 Plans and design docs (start with canon-v1-spec.html)
└── infra/                docker-compose (optional real Postgres + Redis), later CI and deploy configs
```

Web and mobile import the same `@canon/core` package (in `shared/core`), so a change to a type or helper is checked across every app. The v1 spec, [docs/canon-v1-spec.html](docs/canon-v1-spec.html), has the scope, architecture diagrams, data sources and build plan. Open it in a browser: GitHub shows only its source.

## Quick start

Requires **Node.js 20.18+** (22 LTS recommended) and **pnpm 10**. For the Python pipeline, **[uv](https://docs.astral.sh/uv/)** (it installs Python 3.12 for `data-engineering/`, pinned in `.python-version`). Docker is optional.

```bash
npm install -g pnpm@10   # Node 25+ no longer ships Corepack
pnpm install
pnpm db:seed             # creates the schema + sample franchises (The Last of Us, Star Wars)
pnpm dev                 # API on :4000, web on :3000
```

```bash
pnpm test                # Vitest: shared logic + API against an in-memory Postgres
pnpm test:e2e            # Playwright: the core loop in a real browser, on its own seeded database and ports (3100/4100)
                         # first time: pnpm --filter @canon/web exec playwright install chromium
pnpm typecheck
pnpm lint                # ESLint for the TypeScript packages (web: Next.js, React hooks and accessibility rules)
pnpm db:reset            # deletes the local embedded database (never touches DATABASE_URL); then db:seed
pnpm db:backup           # saves the DATABASE_URL database to .data/backups (needs pg_dump)

pip install uv           # or see uv's docs for the standalone installer
cd data-engineering && uv sync && uv run pytest
```

**Real catalogue data** (franchises listed in `data-engineering/franchises.toml`):

```bash
# once: add CANON_CONTACT=<a URL or email> to .env (Wikimedia requires a contact in the User-Agent)
pnpm data:build          # Wikidata + TVmaze + Open Library + Wikipedia → data-engineering/data/out/<run>/catalogue.json
pnpm db:import           # stage + promote the newest bundle (stop pnpm dev first with the embedded database)
```

The first build takes a few minutes (requests are spaced out to respect each source's limits); reruns read the cached responses. Add `TMDB_API_KEY` and `IGDB_CLIENT_ID` / `IGDB_CLIENT_SECRET` to `.env` for film posters and game covers.

**Windows PowerShell:** if you see "running scripts is disabled on this system", either type `pnpm.cmd` / `npm.cmd` instead of `pnpm` / `npm`, or allow local scripts once with `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

- Web: http://localhost:3000. Sign up for your own account, or sign in as the seeded demo user with **`demo@example.com` / `canon-demo`** (development only; demo is an editor, so `/editor` works). Password reset links are printed in the API log unless `RESEND_API_KEY` and `EMAIL_FROM` are set.
- API docs: http://localhost:4000/docs
- Mobile: `pnpm dev:mobile`, then open in Expo Go (set `EXPO_PUBLIC_API_URL` to your computer's LAN IP for a real phone, `http://10.0.2.2:4000` for the Android emulator)

Catalogue data is imported by the Python pipeline in `data-engineering/` (see its README): it writes a checked bundle, and `pnpm db:import` stages it in the `staging` schema and promotes it into the product tables in one transaction. Imports match works by external ID and only fill empty fields, so editors' changes are kept. AniList and MyAnimeList are not used as sources: their terms don't allow it for a tracker like Canon.

## Database: embedded first, real Postgres when you need it

- **No `DATABASE_URL`** → embedded Postgres ([PGlite](https://pglite.dev)) stored in `.data/pglite`. Zero setup, but **only one process can open it** — so the API runs the outbox worker itself, and scripts need the API stopped.
- **`DATABASE_URL` set** → a real Postgres server (`docker compose -f infra/docker-compose.yml up -d`, Neon, Supabase, RDS…). Then you can run `pnpm dev` and `pnpm dev:worker` side by side and scale each.
- **`DATABASE_URL` on another machine** → a hosted database the team shares, with extra safety rules: see [docs/hosting.md](docs/hosting.md) for setup, deploys and the safety rules.

Each write processes its own outbox events, so no worker is needed for ratings and orders to stay up to date.

The schema lives in two places for now: `backend/db/src/schema.ts` (Drizzle, used by code) and `backend/db/sql/NNNN_*.sql` (applied in order on start for a local database, and by deploys for the hosted one; each idempotent). Once you're on a real Postgres, switch to generated migrations:

```bash
pnpm --filter @canon/db exec drizzle-kit generate
```

## Data model

- `works` — one item (a game, a season, a manga…), with `progress_unit` (episode / chapter / hour…) so every medium logs naturally, and `release_date` + `release_date_precision` (day / month / year; first release anywhere)
- `franchises` + `franchise_works` — groups works into one story world
- `work_relations` — "**from** is a **kind** of **to**": adaptation, sequel, prequel, spin-off, side story, remake, alternative
- `work_titles` — alternate and native titles for search (進撃の巨人 = Attack on Titan)
- `external_ids` — Wikidata / TVmaze season / TMDB / IGDB / Open Library ids mapped to our own UUIDv7 ids
- `catalogue_sources` — where each imported work came from (source, id, licence, fetch time, fields, run); `staging.catalogue_runs` keeps every imported bundle and what promotion changed
- `user_entries` — one per user + work: status, rating (0–100, shown however the user likes), progress
- `log_events` — the diary (rewatches, reviews, progress)
- `viewing_orders` + `viewing_order_steps` — per franchise: a **release** order (generated from release dates by the worker) and a **chronological** order (a draft until an editor publishes it). Each step records which source placed it
- `viewing_order_revisions`, `catalogue_revisions` — every editor change, for history and rollback
- `franchise_follows` — franchises a user follows and which order drives their **Up next**
- `follows` (people), `log_likes`, `log_comments`, `lists` + `list_items`, `user_favourites` (favourite four)
- Editorial franchise content on `franchises`: tagline, creators, highlights, content notes, adaptation map
- `outbox_events`

## Choices made for scale

| Choice | Why |
|---|---|
| Separate API, shared by web + mobile | One backend for every client; scales independently |
| UUIDv7 ids | Time-ordered, shard-friendly, don't leak counts |
| Transactional outbox (`outbox_events`) | Logging stays fast; averages, feeds, notifications and search indexing run async; `SKIP LOCKED` lets many workers run |
| Pre-computed rating sums/counts | Never average millions of rows per request |
| Plain Postgres, Docker-friendly | Move hosts (Neon → RDS → anything) without rewrites |
| OpenAPI | Generate clients for partners or other languages |

**Next steps when traffic grows:** read replicas + PgBouncer → Redis caching → Typesense for search → precomputed feeds (fan-out on write) → partition `log_events` by date → split databases by domain.

## Screens (web)

Built to the design mockup ("Franchise Page Mockup" canvas): Plus Jakarta Sans, accent `#C1273F`, one colour per medium.

| Screen | Path | What it does |
|---|---|---|
| Home feed | `/` | What the people you follow logged (filter by medium, paged), likes and comments, "finished the anime, jumped to the manga" items, new lists. Side panel: **Up next** with one-tap "+1", **Your activity** (your latest logs and lists, private ones included), franchises you follow, people with your taste |
| Franchise page | `/franchise/:slug` | Gallery, highlights, your progress and why the next step is next, every version as posters in **chronological or release order** (filter by medium), adaptation map, how each version rates, reviews, where fans started, content notes, lists |
| Log dialog | `?log=:work` on a franchise page, or `/log/:work` | Status for the medium, exact progress (episode chips, hours, chapters), half-star rating on your scale, date, rewatch, platform, review with spoiler flag, share to followers or keep private |
| Log something | `/log` | Search any work to log; your Up next as quick picks |
| Profile and stats | `/u/:username` | Profile card, follow, compare taste, favourite four, franchises across mediums, where your time went, logs per month, how you rate, recent diary, everything logged by medium |
| Year in review | `/u/:username/year/:year` | Shareable 9:16 story card, dark or light, with a taste type |
| Diary | `/u/:username/diary` | Every diary entry, newest first, with reviews. On your own: edit an entry's date, review, rewatch and sharing, or delete it (the work stays in your log) |
| Watchlist | `/u/:username/watchlist` | Works marked "Plan to watch" (or read, or play), most recently added first, filterable by medium |
| Lists | `/lists/new`, `/lists/:id/edit` | Make a list: title, description, works found by search in your order. Your own list page has Edit and Delete; the profile shows your lists |
| Also | `/search`, `/people` (find people by name or @username and follow them), `/u/:username/followers`, `/following`, `/compare`, `/lists/:id`, `/franchises`, `/settings`, `/editor` | |

Hours in stats are estimates: anime episodes 24 min, series episodes 48 min, manga chapters 5 min, comic issues 15 min, book pages 1.2 min, films 2 h; games use the hours you log.

The seed adds three franchises and nine **sample people** with sample logs, reviews, likes, comments and a list, so every screen has something to show. All of that activity is made up.

## Phase 1 status

Done (the [v1 spec](docs/canon-v1-spec.html) has the full scope):

- **Profiles (2)**: `/u/:username` with public fields only (settings never leave the API), favourite four, logged works filterable by medium
- **Follows and feed (3)**: follow and unfollow people, followers and following lists, feed of followed people (your own activity is separate: `GET /feed?scope=mine`), newest first, paged; likes and comments
- **Search (5)**: one box across works, franchises and people; finds works by English, native or alternate title (進撃の巨人 → Attack on Titan); `GET /people?q=` finds people by username or display name
- **Logging, full or partial (6)**: status, exact progress, rating, date, rewatch, platform, review, private entries; remove from log; averages stay right after edits and deletes (tested); fix or delete one diary entry (`PATCH` / `DELETE /me/logs/:id`)
- **Franchise page (7)**, **chronological + release order and progress (8)**, **Up next (9)**, **spoiler-safe mode (10)**
- **Editor tools (11, part)**: approve / unpublish / reorder chronological drafts, revision history with rollback, fix release dates and same-day order
- Stats, year in review, compare taste and lists from the design mockup (planned for later phases, built early to match the mockup)
- **Sign up and sign in (1)**: [Better Auth](https://better-auth.com) inside the API, sessions in Postgres. Email or username + password, sign out, password reset (emailed through Resend when configured), Google sign-in when `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` are set. Delete account in Settings (`DELETE /me`): needs the password, or a sign-in from the last day for Google-only accounts, and takes the account's ratings out of works' averages. Download your data in Settings (`GET /me/export`): a JSON file of everything stored about the account. The website reaches the API through `/api/*` on its own domain (Next.js rewrites), so the session cookie is first-party.
- API rate limiting (429; sign-in endpoints have a tighter limit), and the dev `x-user-id` header is ignored in production
- **Catalogue importers (4, part)**: `data-engineering/` builds franchises from Wikidata (types, dates, cross-site IDs, sequel and adaptation links), splits TV and anime into TVmaze seasons with episode counts and posters, adds Open Library covers and Wikipedia synopses, runs the quality gate, and writes a bundle that `pnpm db:import` promotes

Still to do for phase 1 (the [v1 spec](docs/canon-v1-spec.html) decides which of these ship before the private beta):

- **Auth follow-ups**: email verification, and real sign-in for the mobile app (Better Auth's Expo plugin; until then mobile uses the dev `x-user-id` header)
- **Catalogue importers (4), next steps**: TMDB and IGDB run once their keys are set (not yet tried with real keys); GCD comics, chronological drafts from Wikidata series positions, fuzzy matching for works without a Wikidata ID, a weekly scheduled run, and removing a work's `catalogue_sources` rows when the "merge duplicate works" tool deletes it (they have no foreign key)
- Editor tools: merge duplicate works, add missing works, edit franchise editorial content, roll back catalogue edits from the UI
- **Mobile**: the Expo app still shows the old franchise screen; it needs the new screens
- Error tracking (Sentry)
- TMDB and IGDB are free only for non-commercial use; sign their commercial terms (or replace them) before Canon earns money. Check image rules per source before caching covers.
- The mobile app is on Expo SDK 58 (React Native 0.88). To move to a newer SDK, run `pnpm exec expo install expo@latest` and then `pnpm exec expo install --fix` in `frontend/mobile`.
