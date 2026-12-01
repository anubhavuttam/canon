"""Wikidata: identities, franchise links and cross-site IDs for every medium.

Licence: CC0 (no attribution required). Prefer the dumps at dumps.wikimedia.org for very large loads;
for a curated list of franchises the SPARQL endpoint is enough. Queries are small (50 items each),
paced, and retried on 429/5xx. Send a contact in the User-Agent (CANON_CONTACT).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from urllib.parse import unquote

from ..config import FranchiseSpec
from ..http import Fetcher

SOURCE = "wikidata"
LICENCE = "CC0-1.0"
SPARQL = "https://query.wikidata.org/sparql"
BATCH = 50

# Statements read for every work (truthy values only).
PROPS = {
    "P31": "instance_of",
    "P179": "series",
    "P155": "follows",
    "P156": "followed_by",
    "P144": "based_on",
    "P4947": "tmdb_movie",
    "P4983": "tmdb_tv",
    "P8600": "tvmaze",
    "P5794": "igdb",
    "P648": "openlibrary",
    "P3589": "gcd_series",
    "P1113": "episodes",
    "P2437": "seasons",
    "P1104": "pages",
    "P2635": "parts",
}
ITEM_PROPS = {"P31", "P179", "P155", "P156", "P144"}

PRECISION = {11: "day", 10: "month", 9: "year"}


@dataclass
class Item:
    qid: str
    statements: dict[str, list[str]] = field(default_factory=dict)  # name from PROPS -> values
    label_en: str | None = None  # the English label, or the "mul" (all languages) label when there is none
    label_ja: str | None = None
    description: str | None = None
    sitelinks: int = 0
    enwiki: str | None = None  # English Wikipedia article title
    date: str | None = None  # earliest publication date (else start time, else inception), YYYY-MM-DD
    date_precision: str | None = None
    series_ordinal: dict[str, str] = field(default_factory=dict)  # series qid -> ordinal ("1", "IV"...)
    fetched_at: str = ""

    def first(self, name: str) -> str | None:
        values = self.statements.get(name)
        return values[0] if values else None


def qid_of(uri: str) -> str:
    return uri.rsplit("/", 1)[-1]


def sparql(fetcher: Fetcher, query: str) -> tuple[list[dict], str]:
    res = fetcher.request(
        SOURCE,
        SPARQL,
        method="POST",
        data={"query": " ".join(query.split()), "format": "json"},
        headers={"Accept": "application/sparql-results+json"},
        min_interval=2.0,
    )
    return res.data["results"]["bindings"], res.fetched_at


def members(fetcher: Fetcher, spec: FranchiseSpec) -> list[str]:
    """Works that belong to a franchise: P8345 (media franchise), or in a series (P179) that does."""
    parts = []
    if spec.wikidata:
        parts.append(f"{{ ?w wdt:P8345 wd:{spec.wikidata} }}")
        parts.append(f"{{ ?s wdt:P8345 wd:{spec.wikidata} . ?w wdt:P179 ?s }}")
    if spec.series:
        values = " ".join(f"wd:{s}" for s in spec.series)
        parts.append(f"{{ VALUES ?s {{ {values} }} ?w wdt:P179 ?s }}")
    found: list[str] = []
    if parts:
        rows, _ = sparql(fetcher, f"SELECT DISTINCT ?w WHERE {{ {' UNION '.join(parts)} }}")
        found = [qid_of(r["w"]["value"]) for r in rows]
    ids = list(dict.fromkeys([*found, *spec.items]))
    excluded = set(spec.exclude)
    return sorted((i for i in ids if i not in excluded and i.startswith("Q")), key=lambda q: int(q[1:]))


def _batches(ids: list[str]):
    for i in range(0, len(ids), BATCH):
        yield ids[i : i + BATCH]


def statements(fetcher: Fetcher, ids: list[str]) -> dict[str, Item]:
    items = {i: Item(i) for i in ids}
    props = " ".join(f"wdt:{p}" for p in PROPS)
    for batch in _batches(ids):
        values = " ".join(f"wd:{i}" for i in batch)
        rows, fetched_at = sparql(fetcher, f"SELECT ?w ?p ?v WHERE {{ VALUES ?w {{ {values} }} VALUES ?p {{ {props} }} ?w ?p ?v . }}")
        for i in batch:
            items[i].fetched_at = fetched_at
        for r in rows:
            item = items[qid_of(r["w"]["value"])]
            pid = qid_of(r["p"]["value"])
            value = qid_of(r["v"]["value"]) if pid in ITEM_PROPS else r["v"]["value"]
            item.statements.setdefault(PROPS[pid], [])
            if value not in item.statements[PROPS[pid]]:
                item.statements[PROPS[pid]].append(value)
    return items


def details(fetcher: Fetcher, items: dict[str, Item]) -> None:
    """Labels, description, sitelinks, English Wikipedia title, earliest date and series ordinals."""
    ids = list(items)
    for batch in _batches(ids):
        values = " ".join(f"wd:{i}" for i in batch)
        rows, _ = sparql(
            fetcher,
            f"""SELECT ?w ?links ?article ?label ?desc WHERE {{ VALUES ?w {{ {values} }}
              ?w wikibase:sitelinks ?links .
              OPTIONAL {{ ?article schema:about ?w ; schema:isPartOf <https://en.wikipedia.org/> . }}
              OPTIONAL {{ ?w rdfs:label ?label . FILTER(lang(?label) IN ("en", "mul", "ja")) }}
              OPTIONAL {{ ?w schema:description ?desc . FILTER(lang(?desc) = "en") }} }}""",
        )
        mul: dict[str, str] = {}
        for r in rows:
            item = items[qid_of(r["w"]["value"])]
            item.sitelinks = int(r["links"]["value"])
            if "article" in r:
                item.enwiki = unquote(r["article"]["value"].rsplit("/wiki/", 1)[-1]).replace("_", " ")
            if "label" in r:
                lang = r["label"].get("xml:lang")
                if lang == "en":
                    item.label_en = r["label"]["value"]
                elif lang == "mul":
                    # Wikidata keeps a label that is the same in every language as "mul" instead of "en".
                    mul[item.qid] = r["label"]["value"]
                elif lang == "ja":
                    item.label_ja = r["label"]["value"]
            if "desc" in r:
                item.description = r["desc"]["value"]
        for qid, label in mul.items():
            if not items[qid].label_en:
                items[qid].label_en = label

        date_branches = " UNION ".join(
            f"{{ ?w p:{p} ?st . ?st psv:{p} [ wikibase:timeValue ?date ; wikibase:timePrecision ?prec ] ; wikibase:rank ?rank ."
            f' FILTER(?rank != wikibase:DeprecatedRank) BIND("{p}" AS ?dp) }}'
            for p in ("P577", "P580", "P571")
        )
        rows, _ = sparql(
            fetcher,
            f"""SELECT ?w ?dp ?date ?prec ?series ?ord WHERE {{ VALUES ?w {{ {values} }}
              {date_branches}
              UNION
              {{ ?w p:P179 ?st . ?st ps:P179 ?series . ?st pq:P1545 ?ord . }} }}""",
        )
        # Earliest publication date (P577); for serialised works without one, start time (P580), then inception (P571).
        dates: dict[str, dict[str, tuple[str, str]]] = {}
        for r in rows:
            item = items[qid_of(r["w"]["value"])]
            if "date" in r:
                precision = PRECISION.get(int(r["prec"]["value"]))
                value = r["date"]["value"]
                if not precision or value.startswith("-"):
                    continue
                day, prop = value[:10], r["dp"]["value"]
                best = dates.setdefault(item.qid, {})
                if prop not in best or day < best[prop][0]:
                    best[prop] = (day, precision)
            elif "series" in r:
                item.series_ordinal[qid_of(r["series"]["value"])] = r["ord"]["value"]
        for qid, best in dates.items():
            for prop in ("P577", "P580", "P571"):
                if prop in best:
                    items[qid].date, items[qid].date_precision = best[prop]
                    break


def labels(fetcher: Fetcher, ids: list[str]) -> dict[str, str]:
    """English labels for any items (used to explain rejects, e.g. unknown classes)."""
    out: dict[str, str] = {}
    for batch in _batches(sorted(set(ids))):
        values = " ".join(f"wd:{i}" for i in batch)
        rows, _ = sparql(fetcher, f"SELECT ?i ?l WHERE {{ VALUES ?i {{ {values} }} ?i rdfs:label ?l . FILTER(lang(?l) = 'en') }}")
        out.update({qid_of(r["i"]["value"]): r["l"]["value"] for r in rows})
    return out


def franchise_info(fetcher: Fetcher, qid: str) -> tuple[str | None, str | None, str]:
    """Label and description of the franchise item itself."""
    rows, fetched_at = sparql(
        fetcher,
        f"""SELECT ?label ?desc WHERE {{ OPTIONAL {{ wd:{qid} rdfs:label ?label . FILTER(lang(?label) = "en") }}
          OPTIONAL {{ wd:{qid} schema:description ?desc . FILTER(lang(?desc) = "en") }} }}""",
    )
    row = rows[0] if rows else {}
    return row.get("label", {}).get("value"), row.get("desc", {}).get("value"), fetched_at
