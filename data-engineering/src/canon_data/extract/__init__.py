"""Extract: find each franchise's works on Wikidata and fetch what the other sources know about them.

Raw responses are cached untouched under data/raw/<source>/ by the Fetcher.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from ..clean import classify
from ..config import FranchiseSpec
from ..http import Fetcher
from ..models import Reject
from ..sources import wikidata


@dataclass
class Extracted:
    items: dict[str, wikidata.Item] = field(default_factory=dict)  # kept works, by QID
    franchises: dict[str, set[str]] = field(default_factory=dict)  # QID -> franchise slugs
    media_type: dict[str, str] = field(default_factory=dict)  # QID -> Canon type
    rejects: list[Reject] = field(default_factory=list)
    skipped: dict[str, int] = field(default_factory=dict)  # reason -> count (not works, too obscure)
    franchise_info: dict[str, tuple[str | None, str | None, str]] = field(default_factory=dict)


def extract(fetcher: Fetcher, specs: list[FranchiseSpec], log=print) -> Extracted:
    out = Extracted()
    unknown_classes: dict[str, list[str]] = {}
    for spec in specs:
        ids = wikidata.members(fetcher, spec)
        found = wikidata.statements(fetcher, ids)
        works: dict[str, wikidata.Item] = {}
        for qid, item in found.items():
            media_type, reason = classify(item.statements.get("instance_of", []))
            if media_type:
                works[qid] = item
                out.media_type[qid] = media_type
            elif reason and reason.startswith("unknown"):
                unknown_classes[qid] = item.statements.get("instance_of", [])
            else:
                out.skipped[reason or "excluded"] = out.skipped.get(reason or "excluded", 0) + 1
        wikidata.details(fetcher, works)
        kept = 0
        for qid, item in works.items():
            if qid not in spec.items and item.sitelinks < spec.min_sitelinks:
                out.skipped["fewer sitelinks than min_sitelinks"] = out.skipped.get("fewer sitelinks than min_sitelinks", 0) + 1
                continue
            out.items[qid] = item
            out.franchises.setdefault(qid, set()).add(spec.slug)
            kept += 1
        if spec.wikidata:
            out.franchise_info[spec.slug] = wikidata.franchise_info(fetcher, spec.wikidata)
        log(f"  {spec.slug}: {len(ids)} linked items, {len(works)} works, {kept} kept")

    # Unknown classes become rejects with readable names, so the class list can be extended on purpose.
    # Characters, places and the like are counted but not listed one by one.
    if unknown_classes:
        names = wikidata.labels(fetcher, [c for classes in unknown_classes.values() for c in classes])
        noise = ("character", "fictional", "human", "organization", "location", "species", "planet", "family name", "given name")
        for qid, classes in unknown_classes.items():
            labels = [names.get(c, c) for c in classes]
            if any(n in label.lower() for label in labels for n in noise):
                out.skipped["not a work (character, place, …)"] = out.skipped.get("not a work (character, place, …)", 0) + 1
                continue
            described = ", ".join(f"{c} ({names.get(c, '?')})" for c in classes) or "no instance-of (P31)"
            out.rejects.append(Reject(source="wikidata", source_id=qid, reason=f"unknown media type: {described}"))
    return out
