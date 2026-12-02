"""Match: turn Wikidata items into Canon works and link the other sources to them.

Phase 1 links only by exact IDs stored on the Wikidata item (TVmaze P8600, TMDB P4947, IGDB P5794,
Open Library P648), so every link is certain. Fuzzy title matching (RapidFuzz) comes with sources
that have no Wikidata ID.

TV series and anime series with a TVmaze ID become one work per season ("Andor: Season 1"), the way
Canon tracks shows. Everything else is one work.
"""

from __future__ import annotations

import re
from collections import Counter
from dataclasses import dataclass, field

from ..clean import clean_title, plausible, progress_unit, slugify, strip_html, synopsis, to_date
from ..clean.media import is_film
from ..extract import Extracted
from ..http import Fetcher
from ..models import AltTitle, ExternalId, Provenance, Reject, Work
from ..sources import igdb, openlibrary, tmdb, tvmaze, wikidata, wikipedia

NATIVE_TITLE_TYPES = {"anime", "manga", "light_novel"}
EXTERNAL_ID_SOURCES = {
    "tmdb_movie": "tmdb_movie",
    "igdb": "igdb",
    "openlibrary": "openlibrary",
    "gcd_series": "gcd_series",
}


@dataclass
class Matched:
    works: dict[str, Work] = field(default_factory=dict)  # by work key
    # Each Wikidata item's works in order (one, or one per season), for relations and franchise links.
    by_item: dict[str, list[str]] = field(default_factory=dict)
    rejects: list[Reject] = field(default_factory=list)
    methods: Counter = field(default_factory=Counter)  # "tvmaze via P8600" -> count


def _wd_provenance(item: wikidata.Item, fields: list[str]) -> Provenance:
    return Provenance(source="wikidata", source_id=item.qid, licence=wikidata.LICENCE, fetched_at=item.fetched_at, fields=fields)


def _total(value: str | None) -> int | None:
    try:
        n = int(float(value)) if value is not None else None
    except ValueError:
        return None
    return n if n and n > 0 else None


def _base_work(item: wikidata.Item, media_type: str) -> tuple[Work | None, Reject | None]:
    title = item.label_en or item.label_ja
    if not title:
        return None, Reject(source="wikidata", source_id=item.qid, reason="no English or Japanese title")
    classes = item.statements.get("instance_of", [])
    unit = progress_unit(media_type, classes)
    total = None
    if unit == "episode":
        total = _total(item.first("episodes"))
    elif unit == "page":
        total = _total(item.first("pages"))
    elif unit in ("volume", "issue"):
        total = _total(item.first("parts"))
    date, precision = to_date(item.date, item.date_precision)
    alt = []
    if item.label_en and item.label_ja and media_type in NATIVE_TITLE_TYPES:
        alt.append(AltTitle(title=clean_title(item.label_ja), language="ja"))
    ids = [ExternalId(source="wikidata", id=item.qid)]
    for prop, source in EXTERNAL_ID_SOURCES.items():
        value = item.first(prop)
        if value and not (prop == "tmdb_movie" and not is_film(classes)):
            ids.append(ExternalId(source=source, id=value))
    fields = ["title", "type"] + (["releaseDate"] if date else []) + (["totalUnits"] if total else [])
    return (
        Work(
            key=f"wikidata:{item.qid}",
            slug="",
            type=media_type,
            title=clean_title(title),
            release_date=date,
            release_date_precision=precision,
            progress_unit=unit,
            total_units=total,
            alt_titles=alt,
            external_ids=ids,
            provenance=[_wd_provenance(item, fields)],
        ),
        None,
    )


# TVmaze season names that are only episode ranges ("#1 - #8") or numbers.
_NOT_A_NAME = re.compile(r"^[#\d\s\-–—]*$")


def _season_title(show_title: str, season: tvmaze.Season, only_one: bool) -> str:
    if only_one:
        return show_title
    name = (season.name or "").strip()
    # "Jujutsu Kaisen: The Culling Game" on the show "Jujutsu Kaisen" → "The Culling Game".
    for sep in (": ", " - ", " – "):
        if name.lower().startswith(show_title.lower() + sep):
            name = name[len(show_title) + len(sep) :].strip()
    if name and not name.lower().startswith("season") and not _NOT_A_NAME.match(name) and name.lower() != show_title.lower():
        return f"{show_title}: {name}"
    return f"{show_title}: Season {season.number}"


def _split_seasons(base: Work, item: wikidata.Item, show: tvmaze.Show, matched: Matched) -> list[Work]:
    """One work per TVmaze season.

    Left out: unaired seasons we know nothing about (no premiere date and no episodes), and undated
    seasons of an ended show with no regular episodes listed. The second kind never aired: Death Note has
    a leftover "season 2" with an episode order but only two specials listed.
    """
    seasons = [s for s in show.seasons if s.premiere or (s.episodes and (s.listed or not show.ended))]
    never_aired = sum(1 for s in show.seasons if s.episodes and s not in seasons)
    if never_aired:
        matched.methods["tvmaze season left out (undated and no episodes listed, show ended)"] += never_aired
    if not seasons:
        return []
    show_title = base.title
    show_synopsis = synopsis(show.summary)
    tv_prov = lambda sid, fields: Provenance(source="tvmaze", source_id=sid, licence=tvmaze.LICENCE, fetched_at=show.fetched_at, fields=fields)
    out = []
    for i, s in enumerate(seasons):
        only_one = len(seasons) == 1
        date, precision = to_date(s.premiere)
        summary = synopsis(s.summary) or (show_synopsis if i == 0 else None)
        work = base.model_copy(deep=True)
        work.key = f"tvmaze_season:{s.id}" if not only_one else base.key
        work.title = _season_title(show_title, s, only_one)
        work.synopsis = summary
        # The series' own date is when it began, so it can only stand in for an undated only season.
        # An announced season 5 has no date yet.
        if date or not only_one:
            work.release_date, work.release_date_precision = date, precision
        work.total_units = s.episodes if s.episodes and s.episodes > 0 else (base.total_units if only_one else None)
        work.cover_url = s.image or show.image
        if only_one:
            # The season ID too, so that when a second season airs this work is still found as Season 1
            # (promotion matches works by external ID) instead of a new Season 1 being created.
            work.external_ids += [ExternalId(source="tvmaze", id=str(show.id)), ExternalId(source="tvmaze_season", id=str(s.id))]
        else:
            # The Wikidata item is the whole series, so it can't name any one season.
            work.external_ids = [ExternalId(source="tvmaze_season", id=str(s.id))]
        work.provenance = [
            _wd_provenance(item, ["type"] + (["title"] if only_one else [])),
            tv_prov(f"season:{s.id}" if not only_one else str(show.id), ["title", "releaseDate", "totalUnits", "synopsis", "coverUrl"]),
        ]
        out.append(work)
    matched.methods["tvmaze via Wikidata P8600"] += 1
    return out


def build_works(fetcher: Fetcher, ex: Extracted, log=print) -> Matched:
    matched = Matched()
    igdb_slugs: dict[str, str] = {}

    for qid, item in ex.items.items():
        media_type = ex.media_type[qid]
        base, reject = _base_work(item, media_type)
        if reject:
            matched.rejects.append(reject)
            continue
        assert base is not None
        classes = item.statements.get("instance_of", [])
        works = [base]

        tvmaze_id = item.first("tvmaze")
        if media_type in ("show", "anime") and not is_film(classes) and tvmaze_id:
            show = tvmaze.show(fetcher, tvmaze_id)
            if show:
                works = _split_seasons(base, item, show, matched) or [base]

        if media_type in ("book", "light_novel", "comic") and item.first("openlibrary"):
            olid = item.first("openlibrary")
            found = openlibrary.work(fetcher, olid)
            if found:
                w = works[0]
                fields = []
                if found.cover:
                    w.cover_url, fields = found.cover, fields + ["coverUrl"]
                if found.description and not w.synopsis:
                    w.synopsis, fields = synopsis(found.description), fields + ["synopsis"]
                if found.pages and not w.total_units and w.progress_unit == "page":
                    w.total_units, fields = found.pages, fields + ["totalUnits"]
                if fields:
                    w.provenance.append(Provenance(source="openlibrary", source_id=found.key, licence=openlibrary.LICENCE, fetched_at=found.fetched_at, fields=fields))
                    matched.methods["openlibrary via Wikidata P648"] += 1

        if is_film(classes) and media_type == "movie" and item.first("tmdb_movie") and tmdb.enabled():
            found = tmdb.movie(fetcher, item.first("tmdb_movie"))
            if found:
                w = works[0]
                w.cover_url = found.poster or w.cover_url
                w.synopsis = synopsis(found.overview) or w.synopsis
                w.provenance.append(Provenance(source="tmdb", source_id=found.id, licence=tmdb.LICENCE, fetched_at=found.fetched_at, fields=["coverUrl", "synopsis"]))
                matched.methods["tmdb via Wikidata P4947"] += 1

        if media_type == "game" and item.first("igdb"):
            igdb_slugs[base.key] = item.first("igdb")  # looked up in one batch below

        matched.by_item[qid] = [w.key for w in works]
        for w in works:
            matched.works[w.key] = w

    if igdb_slugs and igdb.enabled():
        found = igdb.games(fetcher, list(igdb_slugs.values()))
        for key, slug in igdb_slugs.items():
            g = found.get(slug)
            if not g:
                continue
            w = matched.works[key]
            w.cover_url = g.cover or w.cover_url
            w.synopsis = synopsis(g.summary) or w.synopsis
            w.provenance.append(Provenance(source="igdb", source_id=slug, licence=igdb.LICENCE, fetched_at=g.fetched_at, fields=["coverUrl", "synopsis"]))
            matched.methods["igdb via Wikidata P5794"] += 1

    # Last resort for a synopsis: the opening of the English Wikipedia article.
    for qid, keys in matched.by_item.items():
        item = ex.items[qid]
        first = matched.works[keys[0]]
        if first.synopsis or not item.enwiki:
            continue
        found = wikipedia.summary(fetcher, item.enwiki.replace("_", " "))
        if found and found.extract:
            first.synopsis = synopsis(found.extract)
            first.provenance.append(Provenance(source="wikipedia", source_id=found.title, licence=wikipedia.LICENCE, fetched_at=found.fetched_at, fields=["synopsis"]))
            matched.methods["wikipedia via Wikidata sitelink"] += 1

    # Covers end up in <img src> on the site: only https URLs are kept.
    for w in matched.works.values():
        if w.cover_url and not w.cover_url.startswith("https://"):
            w.cover_url = None
            matched.methods["cover dropped (not https)"] += 1

    # Dates the quality gate would reject are dropped from the row instead of losing the work.
    for w in list(matched.works.values()):
        if not plausible(w.release_date):
            matched.rejects.append(Reject(source=w.provenance[0].source, source_id=w.provenance[0].source_id, reason=f"implausible release date {w.release_date}"))
            del matched.works[w.key]
            for keys in matched.by_item.values():
                if w.key in keys:
                    keys.remove(w.key)

    assign_slugs(list(matched.works.values()))
    log(f"  built {len(matched.works)} works from {len(matched.by_item)} Wikidata items")
    return matched


def assign_slugs(works: list[Work]) -> None:
    """Slugs from titles. Works that share a title get their type, then their year, added."""
    base = {w.key: slugify(w.title) for w in works}
    for w in works:
        if not any(c.isalpha() for c in base[w.key]):  # e.g. a title in Japanese script only
            base[w.key] = slugify(w.key.replace(":", "-"))
    counts = Counter(base.values())
    with_type = {}
    for w in works:
        s = base[w.key]
        with_type[w.key] = s if counts[s] == 1 else f"{s}-{w.type.replace('_', '-')}"
    counts2 = Counter(with_type.values())
    seen: Counter = Counter()
    for w in sorted(works, key=lambda w: (w.release_date or "9999", w.key)):
        s = with_type[w.key]
        if counts2[s] > 1:
            s = f"{s}-{w.release_date[:4]}" if w.release_date else s
        seen[s] += 1
        w.slug = s if seen[s] == 1 else f"{s}-{seen[s]}"


__all__ = ["Matched", "build_works", "assign_slugs", "strip_html"]
