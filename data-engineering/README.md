# data-engineering

Python pipeline that builds Canon's catalogue from free, openly licensed sources and loads it into the Postgres `staging` schema. The full design is in [../docs/phase-1-technical-plan.md](../docs/phase-1-technical-plan.md).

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

- Writes only to the `staging` schema. `backend/db` owns the product tables and the promotion step.
- Every row records its source, source ID, fetch time and licence.
- AniList and MyAnimeList are not used as sources (their terms forbid it for a tracker like Canon).

## Setup

Requires [uv](https://docs.astral.sh/uv/) (`pip install uv` works); it installs Python 3.12 for this project, pinned in `.python-version`.

```bash
cd data-engineering
uv sync
uv run pytest
```
