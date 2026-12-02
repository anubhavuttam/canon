# Canon — Phase 1 Technical Plan

Dec 1, 2026 · Ayush Kuchya

> Exported from the Claude Doc "Canon — Phase 1 Technical Plan" on 2026-12-01. The system design diagram is saved as [images/phase-1-system-design.png](images/phase-1-system-design.png).

## Summary

Phase 1 delivers Canon's core loop for every medium: find a franchise, see **where to start**, log what you finish, and get told **what's next**. It also lays the foundations everything later needs: real sign-in, profiles, follows and a catalogue covering anime, manga, games, films, TV and books.

Phase 1 is a private beta, not the public launch. Reviews, likes, comments, lists and version comparison come in phases 2 and 3 (part 3 of the earlier design note).

Decisions in this doc:

- **Stack:** stay on TypeScript for the product (Next.js web, Expo mobile, Fastify API, Postgres) and use Python for the data-engineering folder.
- **Data:** Wikidata as the backbone linking every medium, TVmaze for TV and anime series, TMDB for films, IGDB for games, Open Library for books, the Grand Comics Database for comics. All are free for a non-commercial beta; TMDB and IGDB need a licence before Canon earns money. AniList can't be used: its terms ban competing trackers.
- **Repo:** three top-level folders, `frontend/`, `backend/` and `data-engineering/`, with the Postgres schema as the contract between them.

## Phase 1 features

Phase 1 has 11 features. Each has a test for when it's done, and nothing ships without passing it.

**Core feature (confirmed):** a franchise page lists every work in that story world (films, series, games, comics, books, anime, manga), each with its release date. Works are shown in **chronological (in-story) order when a source provides one**, and in release-date order otherwise; the user can switch between the two. The user marks each work as fully completed or partly done (e.g. 4 of 9 episodes, 120 of 300 pages), and the page shows how far through the franchise they are. Recommended ("start here, skip that") orders come in phase 2.

### In scope

| # | Feature | What the user can do | Done when |
| --- | --- | --- | --- |
| 1 | Sign up and sign in | Email + password, Google sign-in, sign out, reset password | The `x-user-id` dev header is rejected in production; sessions live in Postgres |
| 2 | Profiles | Username, display name, avatar, bio; public profile showing what they've logged, filterable by medium | `/u/:username` renders on web and mobile; private fields never leave the API |
| 3 | Follows and feed | Follow and unfollow people, followers and following lists, a feed of what people they follow logged | Feed shows only followed users + self, newest first, paged |
| 4 | Catalogue for every medium | Find anime, manga, light novels, films, TV, games, books and comics | Each medium has an importer, and the seeded franchises contain at least one work of each medium they have |
| 5 | Search | One search box across works, franchises and people | Finds works by English, native or alternate title (進撃の巨人 → Attack on Titan) |
| 6 | Logging (full or partial) | Mark any work as planned, in progress (partly done) or completed; record how far (episodes, chapters, pages, issues, hours), rating, date, rewatch; edit and delete diary entries; watchlist view | Partial progress saves the exact count (4 of 9 episodes); rating averages stay correct after edits and deletes (tested) |
| 7 | Franchise page | Every work in the story world on one timeline, in chronological order where available and release-date order otherwise, each showing its release date, medium and the user's status | Server-rendered and indexable; dates use the first release anywhere; works without a full date are flagged for editors |
| 8 | Chronological + release order, progress | Switch between chronological and release order (chronological is the default when it exists); follow a franchise; works tick off from what they've logged; completion shown as "7 of 12 done" | Release order rebuilds automatically when works or dates change; a chronological order goes live only after an editor approves the draft; the page says which order it shows and its source; a partly done work shows its progress, not a tick |
| 9 | Up next | Home screen: the next unfinished work, in the order they chose, in every franchise they follow | One card per followed franchise, from one API call |
| 10 | Spoiler-safe mode | Synopses of works after their current one stay hidden until tapped | On by default; can be switched off in settings |
| 11 | Editor tools | Approve or fix chronological drafts, fix release dates, merge duplicate works, add missing works, set the order of works released on the same day | Every edit is saved as a revision and can be rolled back |

Required alongside: a credits page with the attribution each data source requires, API rate limiting, error tracking, and a privacy policy.

### Out of scope (later phases)

- **Phase 2, orders:** recommended orders, optional steps, steps covering part of a work (episodes 1–12), drafted from open data (see Data for viewing orders).
- **Phase 2, social:** review pages, likes, comments, lists, notifications, block and report, imports from Letterboxd / MAL / Goodreads.
- **Phase 3, versions:** head-to-head "which did you prefer", the compare page, choice steps in orders.
- **Phase 4:** community-written viewing orders, stats, year in review, paid tier.

## Tech stack

Recommendation: keep the TypeScript stack already in the repo for the product, add Python only for data engineering, and put everything on one PostgreSQL database. One language across web, mobile and API means a type change is checked everywhere at compile time. Python is the standard for data cleaning and matching work.

| Layer | Choice | Why | Rejected, and why |
| --- | --- | --- | --- |
| Web | Next.js 15 (App Router) + Tailwind 4 | Server-rendered franchise pages get indexed by Google, which is the main way new users will find Canon | Plain React SPA: pages aren't indexable. Remix: smaller ecosystem |
| Mobile | Expo (React Native), currently SDK 53 | One codebase for iOS + Android; shares types and the API client with web | Native Swift/Kotlin: two codebases. Flutter: can't share TypeScript code |
| Shared code | `@canon/core` (TypeScript + Zod) | One definition of types, media vocabulary and validation, used by web, mobile and API | Duplicated types per app: they drift apart |
| API | Fastify 5 + Zod + OpenAPI | One backend for web and mobile; fast; request validation and API docs come from the same schema | Next.js API routes: ties mobile to the web deploy. NestJS: heavier than needed |
| Database | PostgreSQL 16+ with Drizzle ORM | Relational data (franchises, works, orders, follows) fits SQL; `pg_trgm` covers phase 1 search; runs on any host | MongoDB: weak for joins like "my progress through this order". Firebase: lock-in |
| Local DB | PGlite (embedded Postgres) | Zero setup on Windows; Docker Postgres when needed | — |
| Auth | Better Auth, sessions stored in Postgres | Email + Google sign-in, works with Expo, no per-user fee, data stays in our database | Clerk / Auth0: monthly cost per user and user data outside our DB |
| Background jobs | Transactional outbox in Postgres + Node worker | Already built; no extra service; rating averages and order regeneration run off the request path | Redis queues (BullMQ): another service to run before it's needed |
| Search | Postgres trigram (phase 1) | Already working, including native titles | Typesense / Meilisearch: add when typo tolerance or scale demands it |
| Data engineering | Python 3.12, uv, httpx, Polars, DuckDB, Pydantic, RapidFuzz, pytest | Fast dataframe cleaning (Polars), local staging and SQL checks (DuckDB), strict record validation (Pydantic), fuzzy title matching (RapidFuzz) | Doing it in TypeScript: weaker data tooling. Spark: far too big for this data size |
| File storage | S3-compatible bucket (Cloudflare R2) | Avatars and cached images; R2 has no egress fees | Storing images in Postgres |
| Hosting (beta) | Web + API on Vercel; Postgres on Supabase (see [hosting.md](hosting.md)) | Free tiers, deploy from GitHub; everything is a standard container or Postgres, so moving later is easy | One big VM: more ops work up front |
| Quality | GitHub Actions CI, Vitest, Playwright, pytest, Sentry | Typecheck, unit, end-to-end and data tests on every PR; errors reported from all apps | — |

Versions shown are what the repo pins today. Python 3.10 is installed on this machine; uv installs 3.12 per project, so no system change is needed.

## Free data APIs

**Biggest finding: AniList can't be Canon's anime and manga source.** Its terms ban use "within competing, non-complementary services", naming anime and manga trackers, and ban mass collection of its data. Canon is a tracker, so the existing `sync:anilist` importer will be deleted: AniList is dropped for good. MyAnimeList's API agreement rules itself out too: it bans imitating MAL's user experience, changing its data and earning fees.

Recommended sources for phase 1, by medium:

| Medium | Source | Cost and commercial use | Rate limit | Attribution | Verified |
| --- | --- | --- | --- | --- | --- |
| All media: identities, franchise links, cross-site IDs | [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) | Free, CC0 public domain, any use | No fixed number; obey 429 and send a User-Agent ([data access](https://www.wikidata.org/wiki/Wikidata:Data_access)) | Not required | Pages opened |
| TV, including anime series | [TVmaze](https://www.tvmaze.com/api) | Free, CC BY-SA: any purpose, including commercial | At least 20 calls / 10 s per IP | Link back to TVmaze; ShareAlike applies to the TV data | Page opened |
| Films (and TV posters) | TMDB | Free for non-commercial use; commercial use needs a written agreement, possibly with fees | Not confirmed | TMDB logo + "uses the TMDB API but is not endorsed or certified by TMDB" | **Not opened** (site blocked here); from search excerpts of TMDB's terms and FAQ |
| Games | [IGDB](https://api-docs.igdb.com/) | Free for non-commercial use under the Twitch Developer agreement; commercial use needs a partnership (partner@igdb.com) | 4 requests/s, 8 open requests | Not confirmed | Docs opened; Twitch agreement not read |
| Books (and manga/light novel volumes by ISBN) | [Open Library](https://openlibrary.org/developers/api) monthly [dumps](https://openlibrary.org/developers/dumps) | Free; Internet Archive asserts no new rights ([licensing](https://openlibrary.org/developers/licensing)); APIs must not be a backend for high-traffic commercial services, so use the dumps | API: 1 req/s, 3 req/s with User-Agent + email | Not stated | Pages opened |
| Manga and light novels | Wikidata + Open Library + editor curation (decided: enough for the beta) | As above | As above | As above | — |
| Comics | [Grand Comics Database](https://www.comics.org/) (GCD) | Free, CC BY-SA 4.0: any purpose, including commercial. Cover images are **not** covered by the licence | API is early: URLs stable, fields may change ([API notes](https://github.com/GrandComicsDatabase/gcd-django/wiki/API)); data downloads need a free GCD account | Credit GCD; ShareAlike applies to the comics data | Licence (site footer) confirmed; API notes not read |

### Not recommended

| Source | Why not |
| --- | --- |
| [AniList](https://docs.anilist.co/guide/terms-of-use) | Bans use in competing tracker services and mass data collection. Commercial licence above $150/month revenue. Rate limit 90/min, currently degraded to 30/min ([rate limiting](https://docs.anilist.co/guide/rate-limiting)). **Decision: dropped.** |
| [MyAnimeList](https://myanimelist.net/static/apiagreement.html) | Bans imitating MAL's user experience, altering its data and earning fees |
| [MangaDex](https://api.mangadex.org/docs/2-limitations/) | No ads or paid services allowed; images must be proxied; built around scanlated chapters |
| [Comic Vine](https://comicvine.gamespot.com/api/) | Non-commercial only; bans reproducing its data; 200 requests / resource / hour |
| Kitsu | Couldn't find its API terms; don't use until they're confirmed in writing |

### Rules the pipeline follows

- **Wikidata is the backbone.** Its items carry the TMDB, IGDB, TVmaze, Open Library and AniList IDs plus "based on" and "part of the series" links. Matching works across sources through Wikidata IDs is far more reliable than matching titles.
- **Bulk dumps beat APIs** where offered (Wikidata, Open Library): no rate limits and no load on their servers.
- **Every row records where it came from** (source, ID, fetch time, licence), so any source can be removed or relicensed later.
- **Images:** phase 1 stores source image URLs only. Rules for copying covers and posters still need confirming per source before anything is cached. GCD's licence excludes its cover images, so comics covers need a separate source or none.
- **Before Canon earns money:** sign TMDB's commercial agreement and an IGDB partnership, or replace both. Both are free only while Canon is non-commercial.

## Data for viewing orders

*Decision: phase 1 shows chronological order wherever these sources provide it (steps 1, 2 and 4 below), and release-date order otherwise. Recommended orders (step 3) come in phase 2.*

**No free API provides ready-made chronological or recommended orders across media.** Every watch-order site found (MCU guides, ChronoWatch, Sequitur) curates its orders by hand, usually on top of TMDB data. But open sources do provide most of the *ingredients*. So the pipeline can **draft** each order automatically, and editors review and fix the draft instead of writing it from scratch.

### What each source gives

| Source | What it gives for orders | Licence / terms | Use it? |
| --- | --- | --- | --- |
| [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) | Series position ([P1545](https://www.wikidata.org/wiki/Property:P1545) on "part of the series"), follows / followed by, "based on", fictional universe ([P1434](https://www.wikidata.org/wiki/Property:P1434)) | CC0 | **Yes**: release order + draft chain. Positions mean different things: MCU films are numbered by release (Iron Man = 1), Star Wars films by episode (I–IX = story order). An editor must say which |
| [Wikipedia](https://en.wikipedia.org/w/api.php?action=query&meta=siteinfo&siprop=rightsinfo&format=json) | Timeline articles, e.g. [Marvel Cinematic Universe timeline](https://en.wikipedia.org/wiki/Marvel_Cinematic_Universe_timeline), which has a "Timeline" section and the official Disney+ order | CC BY-SA 4.0; MediaWiki API allowed with a User-Agent | **Yes**: the best free source of in-story order for big franchises. Parse its tables into a draft, with credit + ShareAlike |
| [IGDB](https://api-docs.igdb.com/#game) | Game fields: `remakes`, `remasters`, `ports`, `dlcs`, `expansions`, `standalone_expansions`, `parent_game`, `collections`, `franchises` | Non-commercial free | **Yes**: marks DLC as optional steps and remasters/ports as "same story, pick one" |
| [TVmaze](https://www.tvmaze.com/api) | Specials flagged significant / insignificant; [alternate lists](https://www.tvmaze.com/faq/40/alternate-episodes) (DVD, verbatim, premiere orders) | CC BY-SA | **Yes**: insignificant specials become optional steps. Alternate lists are broadcast orders, not story order |
| TMDB | TV episode groups of type Original air date, Absolute, DVD, Digital, **Story arc**, Production, TV, created by users; film collections | Non-commercial free | **Maybe**: story-arc and absolute groups help with anime, but they exist only for some shows. Not opened (site blocked here) |
| [Fandom wikis](https://www.fandom.com/terms-of-use) | Detailed timelines for almost every franchise | Text CC BY-SA, but the terms of use ban robots and scrapers without written permission | **By hand only**: editors may read and cite them; no automated import |
| [ChronoWatch](https://github.com/ArjunPerunelly/ChronoWatch), [Sequitur](https://github.com/syedk04/sequitur) | Hand-made chronological orders (JSON); a graph model for tangled franchises | No licence on either repo, so all rights are reserved | **No** data reuse. Sequitur's idea is worth copying: separate release and story tracks, "contested" steps |
| Trakt user lists | People's own watch-order lists | Terms page wouldn't load; Trakt is itself a tracker | **No** until its terms are confirmed |
| Watch-order guide sites, comic reading-order sites | Curated orders | Copyrighted editorial work | **No** |

### How the drafts work

1. **Release order:** fully automatic from release dates (every source). A work dated only to the year or month goes after the work it follows, adapts or remakes, within that year or month.
2. **Chronological draft:** built from a Wikipedia timeline table where one exists; otherwise from Wikidata series positions and follows/followed-by links. Every step records which source placed it.
3. **Recommended draft:** starts from the chronological draft, then applies rules:
   - DLC, expansions and insignificant specials become optional steps.
   - Remakes, remasters and ports of the same story become one step with a choice.
   - Works linked by "based on" (game ↔ show, manga ↔ anime) become choice steps.
   - Anime with a story-arc episode group gets ranges from it.
4. **Editor review:** drafts land in the editor tool marked "unverified". An editor accepts, reorders or adds notes, and only published orders appear to users.

**Comics remain fully manual:** no free, licensed source of comic reading orders was found. GCD's documentation on series links was blocked from here and still needs checking by hand.

**Effect on the open Editors question:** editors now review drafts instead of starting from nothing, so the same team can cover more franchises. Drafting is part of step 5 of the data pipeline.

## Folder structure

The repo becomes three main folders, as you asked, plus a small `shared/` folder. Code that both frontend and backend import (types, media vocabulary, API client) needs a neutral home: kept in `backend/` it would make the apps depend on server code, and copied into both it would drift apart.

```
canon/
├── frontend/
│   ├── web/                 Next.js site (franchise pages, Where to start, Up next)
│   └── mobile/              Expo app for iOS + Android
├── backend/
│   ├── api/                 Fastify REST API, auth, OpenAPI docs at /docs
│   ├── worker/              Outbox worker: rating totals, release-order rebuilds
│   └── db/                  Drizzle schema + SQL migrations (the single source of truth)
├── shared/
│   └── core/                Types, media vocabulary, Zod schemas, typed API client
├── data-engineering/        Python project (uv)
│   ├── pyproject.toml
│   ├── src/canon_data/
│   │   ├── sources/         One module per source: wikidata, tvmaze, tmdb, igdb, openlibrary, gcd
│   │   ├── extract/         Download dumps / call APIs → raw files, untouched
│   │   ├── clean/           Normalise titles, dates, units, languages; drop junk
│   │   ├── match/           Link records across sources (Wikidata IDs first, fuzzy titles second)
│   │   ├── franchise/       Build franchises and work relations from the matched graph
│   │   ├── quality/         Data checks that must pass before loading
│   │   └── load/            Write to the Postgres staging schema, then promote
│   ├── data/                Raw + intermediate files (git-ignored)
│   ├── notebooks/           Exploration only; nothing in production imports from here
│   └── tests/               pytest, with small fixture files per source
├── docs/                    Design docs and decisions
├── infra/                   docker-compose, CI workflows, deploy configs
├── package.json             pnpm workspace root (frontend/*, backend/*, shared/*)
└── pnpm-workspace.yaml
```

### Moving from today's layout

| Today | Moves to |
| --- | --- |
| `apps/web`, `apps/mobile` | `frontend/web`, `frontend/mobile` |
| `apps/api`, `apps/worker` | `backend/api`, `backend/worker` |
| `packages/db` | `backend/db` |
| `packages/core` | `shared/core` |
| `apps/worker/src/sync-anilist.ts` | Deleted; replaced by `data-engineering/` sources (AniList dropped) |

Package names (`@canon/core`, `@canon/db`) stay the same, so imports don't change; only the workspace paths in `pnpm-workspace.yaml` do.

### Boundaries

- **Only `backend/db` changes the schema.** Data engineering reads it and never runs its own `CREATE TABLE` on product tables.
- **Data engineering writes only to a `staging` schema.** A promotion step owned by `backend/db` copies checked rows into the product tables in one transaction.
- **Frontend never touches the database**; it calls the API through `@canon/core`'s typed client.

## System design

One PostgreSQL database is the centre of the system. The apps reach it only through the API, and the data pipeline only through the staging schema.

![Canon phase 1 system design: frontend, backend, database, data pipeline, sources](images/phase-1-system-design.png)

How a request flows: web and mobile call the API with the typed client from `shared/core`. The API saves the change and an outbox job in one transaction, and the worker picks up the job to update rating totals and rebuild release orders. Imported data goes source → extract → validate → clean → match → quality gate → staging, and only checked rows are promoted into the product tables.

## Data engineering pipeline

The pipeline runs in seven stages, and nothing reaches the product tables unless every quality check passes. Each run has a `run_id`, so any load can be traced and reversed.

1. **Extract.** Download dumps (Wikidata, Open Library, GCD) and call APIs (TVmaze, TMDB, IGDB) within each source's rate limit, with retries and back-off on 429. Save responses untouched to `data/raw/<source>/<date>/`, with the source, ID, fetch time and licence of each record. The User-Agent names Canon and a project contact address.
2. **Validate.** Parse each raw record into a Pydantic model per source. A record that fails goes to a `rejects` table with the reason, and is not silently dropped.
3. **Clean.**
   - Titles: Unicode NFKC normalisation, trimmed whitespace, native script kept as an alternate title with its language code.
   - Dates: ISO 8601, with a precision flag (day, month or year), since many sources only know the year.
   - Units: map to Canon's progress units (episode, chapter, volume, issue, hour, page).
   - Media type: map each source's types to Canon's 8 media types; unknown types are rejected, not guessed.
   - Remove duplicates within each source.
4. **Match.** Link records for the same work across sources, in order of confidence:
   1. The same Wikidata item (exact)
   2. A shared external ID, e.g. a TMDB ID stored on the Wikidata item (exact)
   3. A fuzzy title match (RapidFuzz) with the same media type and release year ±1. A score above the threshold auto-links; a score in the grey zone goes to the editor review queue; below that, no link.
5. **Build franchises.** Use Wikidata's links: [based on (P144)](https://www.wikidata.org/wiki/Property:P144), [part of the series (P179)](https://www.wikidata.org/wiki/Property:P179), [follows (P155)](https://www.wikidata.org/wiki/Property:P155) / [followed by (P156)](https://www.wikidata.org/wiki/Property:P156) and [media franchise (P8345)](https://www.wikidata.org/wiki/Property:P8345). They map to Canon's relations: adaptation, sequel and prequel. Then build each franchise's release order from the release dates, and a chronological draft wherever a source provides one, marked unverified until an editor approves it. Recommended drafts are added here in phase 2 (see Data for viewing orders).
6. **Quality gate.** Run the checks below. Any failure stops the run before loading.
7. **Load and promote.** Upsert into the `staging` schema, then one transaction copies changes into the product tables and writes a `catalogue.updated` outbox event. The worker then rebuilds the affected release orders.

Cross-site IDs come from these Wikidata properties (all confirmed): TMDB movie [P4947](https://www.wikidata.org/wiki/Property:P4947), TMDB TV series [P4983](https://www.wikidata.org/wiki/Property:P4983), TVmaze series [P8600](https://www.wikidata.org/wiki/Property:P8600), IGDB game [P5794](https://www.wikidata.org/wiki/Property:P5794), Open Library [P648](https://www.wikidata.org/wiki/Property:P648), ISBN-13 [P212](https://www.wikidata.org/wiki/Property:P212), GCD series [P3589](https://www.wikidata.org/wiki/Property:P3589) and issue [P11308](https://www.wikidata.org/wiki/Property:P11308). AniList and MyAnimeList IDs on Wikidata are used only to match users' own export files when imports arrive in phase 2, never to fetch from those sites.

### Quality checks (the gate)

| Check | Rule | On failure |
| --- | --- | --- |
| Required fields | Every work has a title, media type and progress unit | Stop |
| Unique IDs | No external ID points to two Canon works | Stop |
| Valid units | `total_units` is empty or above 0 | Reject the row |
| Plausible dates | Release date between 1800 and 3 years ahead | Reject the row |
| Clean graph | No self-relations; no sequel loops (A → B → A) | Stop |
| Franchises | Every franchise has at least one work | Stop |
| Row count drift | Each source's row count within ±20% of the last run (starting threshold) | Stop; a person approves |
| Season dates | Every dated season follows one with an earlier date | Report only |
| Match quality | Share of fuzzy matches sent to review is reported each run | Report only |

**Schedule for phase 1:** runs by hand while the catalogue is being built, then weekly from GitHub Actions. Every run writes a short report: rows per source, rejects, matches by method, checks passed.

## Validation

Phase 1 is done when every "Done when" test in the features table passes in CI and on a staging deploy, and the checks below are green.

### How each layer is tested

| Layer | Test | Runs |
| --- | --- | --- |
| Shared types and helpers | Vitest unit tests: rating conversion, status labels, Zod schemas | Every PR |
| API | Vitest against a real Postgres (PGlite): auth required where it should be, input rejected when invalid, rating totals correct after edit and delete | Every PR |
| Viewing-order logic | Unit tests for step completion: completed status, ranges (`progress >= unit_end`), optional steps, works in two franchises | Every PR |
| Database | Migrations apply cleanly to an empty database and to a copy of the previous one | Every PR |
| Web | Playwright: sign up → open a franchise → follow an order → log a work → Up next moves on | Every PR |
| Mobile | The same journey run by hand on Android and iOS before each beta build | Each release |
| Data pipeline | pytest with fixture files per source; the quality gate on every real run | Every PR + every run |
| Security | Can't read or edit another user's entries; editor tools reject non-editors; rate limits return 429 | Every PR |

### Risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| TMDB or IGDB won't license commercial use | Films or games data must be replaced before revenue | Keep every source behind the `sources/` interface with provenance on every row; Wikidata and TVmaze already cover identities and TV under open licences |
| Thin manga and light-novel data without AniList | Manga pages incomplete | Wikidata + Open Library + editor curation for the seeded franchises (decided as enough for the beta) |
| Wrong cross-media matches | A franchise shows the wrong work | Exact ID matches first, review queue for fuzzy matches, editors can merge and split |
| Editorial orders are slow to write | Few franchises have a recommended order | Release order is automatic for every franchise; editors focus on the most popular franchises first |
| Spoilers in notes | Bad first impression | Spoiler-safe mode on by default; notes flagged as spoilers are hidden |
| Free hosting tiers run out | Downtime | All services are standard containers + Postgres, so moving to paid tiers or another host needs no code changes |

## Decisions

- [x] **AniList:** dropped for good. The dev importer is deleted in the folder move.
- [x] **Manga data:** Wikidata + Open Library + editor curation is enough for the beta.
- [x] **Comics:** included in phase 1, from the Grand Comics Database.
- [x] **Viewing orders:** chronological order wherever a source provides one (after editor approval), release-date order otherwise; recommended orders move to phase 2.
- [x] **Editors:** in phase 1 editors only approve or fix chronological drafts and fix catalogue data; nobody writes orders from scratch. Who writes recommended orders is decided before phase 2.
- [x] **Ranges:** steps covering part of a work move to phase 2 with the other orders. Partial progress on a work (4 of 9 episodes) is in phase 1.
- [x] **Hosting:** Vercel (web + API) + Supabase Postgres, changed 2026-12-02 from Vercel + Railway or Fly.io + Neon to stay free. See [hosting.md](hosting.md).
- [x] **Folder move:** `frontend/` / `backend/` / `shared/` / `data-engineering/` approved.

## Sources

Pages opened for this doc:

- AniList: [terms of use](https://docs.anilist.co/guide/terms-of-use), [rate limiting](https://docs.anilist.co/guide/rate-limiting)
- MyAnimeList: [API licence and developer agreement](https://myanimelist.net/static/apiagreement.html)
- TVmaze: [API](https://www.tvmaze.com/api)
- IGDB: [API docs](https://api-docs.igdb.com/)
- Open Library: [API](https://openlibrary.org/developers/api), [dumps](https://openlibrary.org/developers/dumps), [licensing](https://openlibrary.org/developers/licensing)
- Wikidata: [licensing](https://www.wikidata.org/wiki/Wikidata:Licensing), [data access](https://www.wikidata.org/wiki/Wikidata:Data_access), property labels via the Wikidata API
- Grand Comics Database: [home page and licence notice](https://www.comics.org/)
- MangaDex: [limitations](https://api.mangadex.org/docs/2-limitations/)
- Comic Vine: [API](https://comicvine.gamespot.com/api/)

Opened for the viewing-order research: [Wikipedia licence (siteinfo API)](https://en.wikipedia.org/w/api.php?action=query&meta=siteinfo&siprop=rightsinfo&format=json), [Marvel Cinematic Universe timeline](https://en.wikipedia.org/wiki/Marvel_Cinematic_Universe_timeline) (section list via API), [Fandom terms of use](https://www.fandom.com/terms-of-use), [IGDB game fields](https://api-docs.igdb.com/#game), [TVmaze alternate episodes](https://www.tvmaze.com/faq/40/alternate-episodes), [ChronoWatch](https://github.com/ArjunPerunelly/ChronoWatch), [Sequitur](https://github.com/syedk04/sequitur), [Trakt API docs](https://trakt.docs.apiary.io/), and a Wikidata query of MCU and Star Wars series positions. TMDB episode-group types are from search excerpts of TMDB's [API reference](https://developer.themoviedb.org/reference/tv-episode-group-details), not opened.

Not opened (blocked from this environment), so check by hand before relying on them: TMDB [API terms of use](https://www.themoviedb.org/api-terms-of-use) and [FAQ](https://developer.themoviedb.org/docs/faq); the [Twitch developer agreement](https://www.twitch.tv/p/legal/developer-agreement/) that covers IGDB.
