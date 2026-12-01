# Viewing order, version comparison and the social layer

Status: **draft for review** · 2026-12-01

> Phase 1 scope (what ships first) is set in [../phase-1-technical-plan.md](../phase-1-technical-plan.md). This note is the longer-term design for viewing orders, version comparison and the social layer.

Canon is Letterboxd for whole story worlds: a social network where people log, rate and review every version of a story (game, show, film, anime, manga, light novel, comic, book) and learn **what order to experience a franchise in** and **which version is best**.

Priorities (confirmed):

1. **Viewing order**: the most important feature
2. **Which version is best**
3. **Letterboxd-style social network**
4. **Everyone from day one**: all media count equally, not anime first

This doc has three parts: the viewing-order design (part 1), how version comparison builds on it (part 2) and a full Letterboxd feature audit with what Canon still needs (part 3).

---

## Part 1: Viewing order

### What the user sees

On every franchise page the first tab is **Where to start**. It shows a vertical path through the franchise:

```
The Last of Us · Recommended order          [Release ▾] [Chronological] [Community…]

 ✓ 1  The Last of Us Part I            Game  · ~15 h
 ✓ 2  Left Behind                      Game  · ~3 h   (optional)
 ▶ 3  The Last of Us — Season 1        Series · 9 ep   ← Up next · 4 / 9
   4  The Last of Us Part II           Game  · ~25 h
```

When two versions tell the same part of the story, the step becomes a **choice**:

```
   2  The journey west — pick one
      ┌──────────────────────┐   ┌──────────────────────┐
      │ Part I (game)        │   │ Season 1 (series)    │
      │ ★ 4.6  · 12k ratings │   │ ★ 4.2  · 9k ratings  │
      │ 71% of people who    │   │ 29%                  │
      │ did both prefer this │   │                      │
      └──────────────────────┘   └──────────────────────┘
```

Across media it also answers **where to continue**: "You finished Frieren season 1 (anime). Continue with the **manga from chapter 61**."

### Kinds of order

| Kind | Who makes it | Notes |
|---|---|---|
| **Release** | Generated automatically | Sorted by release date. Rebuilt by the worker when a franchise's works change. |
| **Chronological** | Canon editors | In-universe story order. |
| **Recommended** | Canon editors | The default "start here" path, which can include choices and optional steps. One per franchise is **featured**. |
| **Community** | Any user | "Anime only", "Games only", "Skip the filler", "Shortest complete story". Upvoted; the best can be promoted to featured. |

**Recommendation:** at launch, only release (generated) and editorial orders. Community orders come in phase 3, after moderation tools exist. An empty or wrong order on a popular franchise does more damage than having none.

### Core model: order → slots → options

- An **order** belongs to one franchise.
- An order is a list of **slots** (steps). A slot is one part of the story, such as "Season 1" or "The Shiganshina arc".
- A slot has one or more **options**. Each option is a work, optionally limited to a **range** (episodes 1–12, chapters 1–38) in that work's own progress unit.
  - One option: a normal step.
  - Several options: a **choice**, meaning different versions of the same part of the story. One can be marked as the recommended pick. This is where version comparison comes in (part 2).
- A slot can be **optional** (recap films, side stories, filler).
- Notes on slots and options can be marked as **spoilers**.

Ranges matter because adaptations rarely line up one-to-one with their source. Option ranges let the order say "anime S1 = manga ch. 1–60, so continue at ch. 61" without any special code: the next slot simply has the manga option starting at 61.

### Schema (draft)

Follows the existing conventions: UUIDv7 ids, `created_at`, cascade deletes, counts precomputed through the outbox.

```sql
CREATE TYPE order_kind   AS ENUM ('release', 'chronological', 'recommended', 'community');
CREATE TYPE order_status AS ENUM ('draft', 'published', 'hidden');

CREATE TABLE viewing_orders (
  id            uuid PRIMARY KEY,
  franchise_id  uuid NOT NULL REFERENCES franchises(id) ON DELETE CASCADE,
  slug          text NOT NULL,                 -- 'release', 'chronological', 'anime-only'
  kind          order_kind NOT NULL,
  status        order_status NOT NULL DEFAULT 'draft',
  title         text NOT NULL,
  description   text,
  author_id     uuid REFERENCES users(id) ON DELETE SET NULL,  -- NULL = Canon / generated
  is_featured   boolean NOT NULL DEFAULT false,
  revision      integer NOT NULL DEFAULT 1,
  vote_score    integer NOT NULL DEFAULT 0,    -- outbox-maintained
  follower_count integer NOT NULL DEFAULT 0,   -- outbox-maintained
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (franchise_id, slug)
);
-- at most one featured order per franchise
CREATE UNIQUE INDEX viewing_orders_featured ON viewing_orders (franchise_id) WHERE is_featured;

CREATE TABLE viewing_order_slots (
  id            uuid PRIMARY KEY,
  order_id      uuid NOT NULL REFERENCES viewing_orders(id) ON DELETE CASCADE,
  position      integer NOT NULL,
  title         text,                          -- optional: 'The journey west'
  note          text,
  note_spoiler  boolean NOT NULL DEFAULT false,
  is_optional   boolean NOT NULL DEFAULT false,
  UNIQUE (order_id, position)
);

CREATE TABLE viewing_order_options (
  id            uuid PRIMARY KEY,
  slot_id       uuid NOT NULL REFERENCES viewing_order_slots(id) ON DELETE CASCADE,
  work_id       uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  position      smallint NOT NULL DEFAULT 0,
  unit_start    integer,                       -- NULL = from the beginning
  unit_end      integer,                       -- NULL = to the end
  is_recommended boolean NOT NULL DEFAULT false,
  note          text,
  note_spoiler  boolean NOT NULL DEFAULT false,
  CHECK (unit_start IS NULL OR unit_end IS NULL OR unit_start <= unit_end)
);
CREATE INDEX viewing_order_options_work ON viewing_order_options (work_id);

-- Full snapshot per edit: history, diffs, rollback, moderation.
CREATE TABLE viewing_order_revisions (
  order_id      uuid NOT NULL REFERENCES viewing_orders(id) ON DELETE CASCADE,
  revision      integer NOT NULL,
  snapshot      jsonb NOT NULL,                -- slots + options as saved
  author_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  summary       text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (order_id, revision)
);

-- Which order a user is following for a franchise (drives "Up next").
CREATE TABLE user_franchise_orders (
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  franchise_id  uuid NOT NULL REFERENCES franchises(id) ON DELETE CASCADE,
  order_id      uuid NOT NULL REFERENCES viewing_orders(id) ON DELETE CASCADE,
  started_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, franchise_id)
);

-- Phase 3: community voting on orders.
CREATE TABLE viewing_order_votes (
  user_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id  uuid NOT NULL REFERENCES viewing_orders(id) ON DELETE CASCADE,
  value     smallint NOT NULL CHECK (value IN (-1, 1)),
  PRIMARY KEY (user_id, order_id)
);
```

Change to existing tables: **`works.release_date date`** (keep `release_year` for works with only a year). Release order needs better precision than the year: two seasons in the same year currently fall back to `franchise_works.position`.

Editing an order replaces all its slots and options in one transaction, increments `revision` and writes a snapshot. Orders are small (tens of slots), so a full replace is simpler and safer than patching individual slots.

### Progress and "Up next"

No new progress state is needed: a user's existing `user_entries` already say what they've done.

- An option is **done** when the entry is `completed`, or when `progress >= unit_end` (for a ranged option).
- A slot is **done** when any of its options is done. Choosing a different version from the recommended one still counts.
- **Up next** = the first slot that isn't done and isn't optional, in the order the user follows. If they've started an option in that slot, it shows that option with its progress; otherwise it shows the recommended option.
- With no row in `user_franchise_orders`, the user follows the featured order. Logging anything in a franchise automatically starts following it.

`GET /me/up-next` returns one card per franchise the user is following. This becomes the home screen of the app: the daily reason to open Canon.

**Spoiler-safe mode** (on by default): on the franchise page, synopses and notes for slots after the user's current one are collapsed.

### API (draft)

| Method | Path | Purpose |
|---|---|---|
| GET | `/franchises/:slug/orders` | List orders (summaries, featured first) |
| GET | `/franchises/:slug/orders/:orderSlug` | Full order: slots, options, works; plus my progress per slot if signed in |
| PUT | `/me/franchises/:slug/order` | Follow an order `{ orderId }` |
| GET | `/me/up-next` | Next step for every franchise I'm following |
| POST | `/franchises/:slug/orders` | Create an order (editors now; any user in phase 3) |
| PUT | `/orders/:id` | Replace slots/options; bumps revision |
| GET | `/orders/:id/revisions` | History |
| POST | `/orders/:id/vote` | `{ value: 1 \| -1 }` (phase 3) |

Outbox events: `order.saved` (rebuild caches, search index), `order.voted`, `order.followed`, `franchise.works_changed` (regenerate the release order).

### Phases

1. **Ordered paths**: schema, `release_date`, generated release order, editor-made recommended and chronological orders (seeded for TLOU and Frieren), "Where to start" tab on web and mobile, `/me/up-next`.
2. **Choices and comparison**: choice slots on the page, version preferences (part 2), "continue from chapter X".
3. **Community orders**: user-created orders, voting, revisions UI, reporting, promoting the best one to featured.

---

## Part 2: Which version is best

Averages alone give the wrong answer. Manga readers and anime watchers rate on different curves, and each version is rated mostly by its own fans. The honest signal is: **of the people who experienced both, which did they prefer?**

### Head-to-head preferences

```sql
CREATE TABLE version_preferences (
  user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  work_a_id        uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,  -- always the smaller id
  work_b_id        uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  preferred_work_id uuid,                       -- NULL = "equally good"
  created_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, work_a_id, work_b_id),
  CHECK (work_a_id < work_b_id)
);

CREATE TABLE version_matchups (               -- outbox-maintained totals
  work_a_id uuid NOT NULL, work_b_id uuid NOT NULL,
  a_wins integer NOT NULL DEFAULT 0, b_wins integer NOT NULL DEFAULT 0, ties integer NOT NULL DEFAULT 0,
  PRIMARY KEY (work_a_id, work_b_id)
);
```

- **Only people who logged both works** can vote (checked in the API), which keeps the result credible.
- **The prompt appears at the right moment:** when someone completes a work that has a related version they've also completed, they're asked "Which did you prefer?" A single tap, so it gets answered.
- Any two works can be compared, whether or not they share a slot. Slots and `adaptation`/`remake`/`alternative` relations decide which pairs get prompted.

### Where it shows up

- **Choice slots** in viewing orders (part 1).
- **Compare page** `/franchise/:slug/compare`: every version side by side with average rating, rating distribution, head-to-head result, length (episodes, hours, chapters) and top reviews from people who did both.
- **Work pages**: "Also exists as: Series (★ 4.2), and 71% of people prefer the game."

API: `POST /me/version-preferences { workA, workB, preferred }` and `GET /franchises/:slug/compare`.

---

## Part 3: Letterboxd feature audit

Legend: ✅ exists · 🟡 partial · ❌ missing. Priorities: **P0** = needed before public launch, **P1** = soon after, **P2** = later.

### Accounts and profiles

| Feature | Letterboxd | Canon today | Canon needs | Pri |
|---|---|---|---|---|
| Sign up / sign in | Email, Apple, Google | ❌ dev header only | Better Auth, sessions in Postgres | **P0** |
| Profile | Avatar, bio, location, website, pronouns | ❌ username + display name only | Same, plus a banner | **P0** |
| Favourite four | 4 favourite films on the profile | ❌ | Favourites **per medium**, or a mixed top 4 | **P0** |
| Profile tabs | Films, diary, reviews, watchlist, lists, likes, network | ❌ | Same, filterable by medium | **P0** |
| Stats | Per-year stats (Pro) | ❌ | Hours watched/played/read, by medium/genre/year | P1 |
| Year in review | Annual recap | ❌ | Cross-medium wrap-up, made to share | P1 |
| Privacy | Private/public options, blocking | ❌ | Block, mute, private diary entries | **P0** |

### Logging and rating

| Feature | Letterboxd | Canon today | Canon needs | Pri |
|---|---|---|---|---|
| Diary | Date, rating, rewatch, review | ✅ `log_events` | Edit / delete entries (no endpoints) | **P0** |
| Half-star ratings | 0.5–5 | ✅ 0–100 with display scales | User setting for display scale | **P0** |
| Like (heart) a film | Separate from rating | ❌ | `works` like, separate from rating | **P0** |
| Watchlist | Dedicated list | 🟡 status `planned` | Watchlist view and endpoints, "in watchlist" badge | **P0** |
| Tags on entries | Free-form tags | ❌ | `log_event_tags` | P1 |
| Rating distribution | Histogram on each film | ❌ only sum/count | 11-bucket histogram per work (outbox) | **P0** |
| Fans count | Number of people with it in favourites | ❌ | From favourites | P1 |
| Watched-on / platform | Where you watched | ❌ | Platform for games, format for books (paper/ebook/audio), sub/dub | P2 |
| Episode / chapter logging | — (films only) | 🟡 progress number | Log individual episodes or chapters, with ratings per episode later | P1 |

### Reviews and conversation

| Feature | Letterboxd | Canon today | Canon needs | Pri |
|---|---|---|---|---|
| Review pages | Each review has its own URL | ❌ review is a field on a log event | `GET /reviews/:id`, review page on web | **P0** |
| Likes on reviews | ✅ | ❌ | `review_likes` | **P0** |
| Comments | On reviews and lists | ❌ | `comments` (polymorphic: review/list/order) | **P0** |
| Spoiler hiding | Blur until clicked | 🟡 flag stored, not used in UI | Blur in web + mobile | **P0** |
| Popular / recent / friends' reviews | Sorts on each film | ❌ | Review sorts on work pages | **P0** |
| Franchise reviews | — | ❌ | Review a whole franchise ("the story as a whole") | P1 |

### Lists

| Feature | Letterboxd | Canon today | Canon needs | Pri |
|---|---|---|---|---|
| User lists | Ranked/unranked, notes per item | ❌ | `lists`, `list_items` (any mix of media) | **P0** |
| Likes and comments on lists | ✅ | ❌ | Shares `likes` / `comments` with reviews | **P0** |
| Popular lists | Browse page | ❌ | Trending lists | P1 |
| Viewing orders as lists | — | — | Community viewing orders are list-like, but ordered and tied to a franchise; keep them separate | — |

### Social graph and activity

| Feature | Letterboxd | Canon today | Canon needs | Pri |
|---|---|---|---|---|
| Follow / unfollow | ✅ | 🟡 table only, no endpoints | `PUT/DELETE /users/:u/follow`, followers / following lists | **P0** |
| Friends activity feed | Logs, reviews, likes, lists, follows | 🟡 logs only | More event types; fan-out on write later | **P0** |
| "Friends who've seen this" | On each film page | ❌ | Friends' ratings on work + franchise pages | **P0** |
| Notifications | Likes, comments, follows, replies | ❌ | `notifications` table, written by the outbox worker; push on mobile | **P0** |
| Popular with friends | Home page | ❌ | | P1 |

### Discovery and catalogue

| Feature | Letterboxd | Canon today | Canon needs | Pri |
|---|---|---|---|---|
| Search | Films, people, lists, members | 🟡 works only | Users, lists, franchises, people | **P0** |
| Catalogue for every medium | TMDB | 🟡 AniList only | **IGDB (games), TMDB (films/TV), Open Library or Google Books (books)**, ComicVine (comics) | **P0** |
| People pages | Cast, crew, studios | ❌ | Creators across media: author, director, studio, developer, voice cast | P1 |
| Browse | By genre, year, decade, popularity, country | ❌ | Same, plus by medium | P1 |
| Trending / popular this week | ✅ | ❌ | Outbox-maintained counters | P1 |
| Where to watch | JustWatch integration | ❌ | Where to watch, play or read; check licensing | P2 |

### Trust, safety, growth, money

| Feature | Letterboxd | Canon today | Canon needs | Pri |
|---|---|---|---|---|
| Report / moderation | Report reviews, users | ❌ | Reports queue and admin tools; needed before community orders | **P0** |
| Rate limits / spam protection | ✅ | ❌ | API rate limiting | **P0** |
| Import from other sites | Letterboxd CSV import from IMDb etc. | ❌ | **Letterboxd CSV, MAL/AniList, Goodreads CSV, Backloggd**: the main growth lever for "everyone from day one" | **P0** |
| Data export | CSV export | ❌ | CSV / JSON export | P1 |
| Paid tier | Pro / Patron (no ads, stats, filters) | ❌ | Undecided; stats and year in review are natural paid features | P2 |
| Share cards | Images for social media | ❌ | Shareable images for reviews, viewing-order progress, year in review | P1 |

### Canon's own features (beyond Letterboxd)

- **Viewing orders** with progress and "Up next" (part 1)
- **Head-to-head version comparison** (part 2)
- **Franchise completion**: "You've done 7 of 12 works in this franchise"
- **Continue across media**: "finished the anime, so start the manga at chapter 61"
- **Medium-aware wording and progress**, which already exists

---

## Suggested build order

1. **Foundations:** real auth, user profiles, follow endpoints, IGDB + TMDB importers, `release_date`.
2. **Viewing order, phase 1** (the main feature): editorial orders, Where to start, Up next.
3. **Social core:** review pages, likes, comments, lists, spoiler blur, rating histogram, notifications, block/report.
4. **Version comparison:** choice slots, head-to-head prompts, compare page.
5. **Imports from other trackers**, in time for launch marketing.
6. **Community viewing orders**, after moderation tools are in place.
7. P1 discovery and stats features.

## Open questions

1. **Who writes the first viewing orders?** You or a small editor team for the top ~100 franchises, or community from the start?
2. **How fine-grained are ranges at launch?** Whole works only (simpler) or episode/chapter ranges right away (needed for "continue at chapter 61")?
3. **Favourites:** a mixed favourite four, or a favourite four per medium?
4. **How you'll make money and when you'll launch**: still open; this affects whether stats/year in review are paid.
