# data-engineering

Python pipeline that builds Canon's catalogue from free, openly licensed sources into a checked bundle that `pnpm db:import` stages and promotes. The design and its v1 plan are in [../docs/canon-v1-spec.html](../docs/canon-v1-spec.html), section 6 and appendix B.

```
src/canon_data/
├── sources/     one module per source: wikidata, tvmaze, tmdb, igdb, openlibrary, gcd
├── extract/     dumps / API calls → data/raw/<source>/<date>/, untouched
├── clean/       validate (Pydantic), normalise titles, dates, units, media types
├── match/       link the same work across sources (Wikidata IDs first, fuzzy titles second)
├── franchise/   franchises, relations, release order + chronological drafts
├── quality/     the gate: any failed check stops the run
└── load/        upsert into the staging schema only
data/            raw + intermediate files (git-ignored)
notebooks/       exploration only
tests/           pytest
```

## Rules

- Never writes to the product tables. It writes a checked bundle; `backend/db` stages it in the `staging` schema and owns the promotion step. (The local embedded database lives inside Node, so Python hands over a file instead of connecting.)
- Every row records its source, source ID, fetch time and licence.
- AniList and MyAnimeList are not used as sources (their terms forbid it for a tracker like Canon).

## Running it

```bash
uv run canon-data build                    # all franchises in franchises.toml
uv run canon-data build --only dune halo   # some of them
uv run canon-data build --offline          # cached responses only
uv run canon-data build --accept-drift     # after a person has checked a >20% change in row counts
```

Then, from the repo root, `pnpm db:import` loads the newest bundle (stop `pnpm dev` first when using the embedded database).

Each run writes `data/out/<run_id>/catalogue.json` (the bundle) and `report.json` (rows per source, rejects, matches by method, checks). If the quality gate fails, only the report is written.

### What comes from where

| Source | Used for | How it's linked |
| --- | --- | --- |
| Wikidata (CC0) | Which works belong to a franchise, media type, title (+ Japanese title for anime/manga), release date and precision, sequel and adaptation links, cross-site IDs | Franchise item (P8345) and series (P179) |
| TVmaze (CC BY-SA) | TV and anime split into seasons: episode counts, premiere dates, summaries, posters | TVmaze ID on Wikidata (P8600) |
| Open Library | Book covers, descriptions, page counts | Open Library ID on Wikidata (P648) |
| Wikipedia (CC BY-SA) | A short synopsis when nothing else has one | English sitelink on Wikidata |
| TMDB (optional) | Film posters and overviews, when `TMDB_API_KEY` is set | TMDB ID on Wikidata (P4947) |
| IGDB (optional) | Game covers and summaries, when `IGDB_CLIENT_ID` / `IGDB_CLIENT_SECRET` are set | IGDB slug on Wikidata (P5794) |

Only exact IDs are used for links, so every match is certain. Wikidata types (P31) map to Canon's media types through an explicit list in `clean/media.py`; anything else is rejected with its type named in the report, so the list grows on purpose. Every request carries a User-Agent with `CANON_CONTACT` (required by Wikimedia), is paced per source, retried on 429/5xx, and cached under `data/raw/<source>/`.

## Setup

Requires [uv](https://docs.astral.sh/uv/) (`pip install uv` works); it installs Python 3.12 for this project, pinned in `.python-version`.

```bash
cd data-engineering
uv sync
uv run pytest
```
