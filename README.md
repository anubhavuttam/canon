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
├── docs/                 Plans and design docs (start with phase-1-technical-plan.md)
└── infra/                docker-compose (optional real Postgres + Redis), later CI and deploy configs
```

Web and mobile import the same `@canon/core` package (in `shared/core`), so a change to a type or helper is checked across every app. The phase 1 plan, data sources and system design are in [docs/phase-1-technical-plan.md](docs/phase-1-technical-plan.md).

## Quick start

Requires **Node.js 20.18+** (22 LTS recommended). Docker is optional.

```bash
npm install -g pnpm@10   # Node 25+ no longer ships Corepack
pnpm install
pnpm db:seed             # creates the schema + The Last of Us sample franchise
pnpm dev                 # API on :4000, web on :3000
```

**Windows PowerShell:** if you see "running scripts is disabled on this system", either type `pnpm.cmd` / `npm.cmd` instead of `pnpm` / `npm`, or allow local scripts once with `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

- Web: http://localhost:3000
- API docs: http://localhost:4000/docs
- Mobile: `pnpm dev:mobile`, then open in Expo Go (set `EXPO_PUBLIC_API_URL` to your computer's LAN IP for a real phone, `http://10.0.2.2:4000` for the Android emulator)

Catalogue data is imported by the Python pipeline in `data-engineering/` (see its README). AniList and MyAnimeList are not used as sources: their terms don't allow it for a tracker like Canon.

## Database: embedded first, real Postgres when you need it

- **No `DATABASE_URL`** → embedded Postgres ([PGlite](https://pglite.dev)) stored in `.data/pglite`. Zero setup, but **only one process can open it** — so the API runs the outbox worker itself, and scripts need the API stopped.
- **`DATABASE_URL` set** → a real Postgres server (`docker compose -f infra/docker-compose.yml up -d`, Neon, Supabase, RDS…). Then you can run `pnpm dev` and `pnpm dev:worker` side by side and scale each.

The schema lives in two places for now: `backend/db/src/schema.ts` (Drizzle, used by code) and `backend/db/sql/0000_init.sql` (applied on start, idempotent). Once you're on a real Postgres, switch to generated migrations:

```bash
pnpm --filter @canon/db exec drizzle-kit generate
```

## Data model

- `works` — one item (a game, a season, a manga…), with `progress_unit` (episode / chapter / hour…) so every medium logs naturally
- `franchises` + `franchise_works` — groups works into one story world
- `work_relations` — "**from** is a **kind** of **to**": adaptation, sequel, prequel, spin-off, side story, remake, alternative
- `work_titles` — alternate and native titles for search (進撃の巨人 = Attack on Titan)
- `external_ids` — AniList / MAL / IGDB / TMDB ids mapped to our own UUIDv7 ids
- `user_entries` — one per user + work: status, rating (0–100, shown however the user likes), progress
- `log_events` — the diary (rewatches, reviews, progress)
- `follows`, `outbox_events`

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

## Not done yet

- **Auth is a dev placeholder** (`x-user-id` header, falls back to the seeded `demo` user outside production). Add [Better Auth](https://www.better-auth.com) with sessions in Postgres before launch.
- The `data-engineering/` pipeline is a skeleton: no source importers are implemented yet (Wikidata, TVmaze, TMDB, IGDB, Open Library, GCD).
- TMDB and IGDB are free only for non-commercial use; sign their commercial terms (or replace them) before Canon earns money. Check image rules per source before caching covers.
- The mobile app pins Expo SDK 53; run `npx expo install expo@latest --fix` in `frontend/mobile` to move to the newest SDK.
