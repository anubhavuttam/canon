"""Franchises and relations from Wikidata's links.

- follows (P155) / followed by (P156) → sequel (of a show's last dated season, not one only announced)
- based on (P144) → adaptation
- seasons split from one series → each season is a sequel of the one before

Positions follow release dates; the worker builds the published release order from them. Chronological
drafts are not built yet (series ordinals mean different things per franchise; an editor must say which).
"""

from __future__ import annotations

from ..config import FranchiseSpec
from ..extract import Extracted
from ..match import Matched
from ..models import Franchise, FranchiseWork, Provenance, Relation
from ..sources import wikidata


def relations(ex: Extracted, matched: Matched) -> list[Relation]:
    out: dict[tuple[str, str, str], Relation] = {}

    def add(frm: str, to: str, kind: str, source: str) -> None:
        if frm != to:
            out.setdefault((frm, to, kind), Relation(from_=frm, to=to, kind=kind, source=source))

    def last(keys: list[str]) -> str:
        return next((k for k in reversed(keys) if matched.works[k].release_date), keys[-1])

    for qid, keys in matched.by_item.items():
        if not keys:
            continue
        item = ex.items[qid]
        head, tail = keys[0], last(keys)
        for prev, nxt in zip(keys, keys[1:]):
            add(nxt, prev, "sequel", "tvmaze")
        for other in item.statements.get("follows", []):
            if matched.by_item.get(other):
                add(head, last(matched.by_item[other]), "sequel", "wikidata")
        for other in item.statements.get("followed_by", []):
            if matched.by_item.get(other):
                add(matched.by_item[other][0], tail, "sequel", "wikidata")
        for other in item.statements.get("based_on", []):
            if matched.by_item.get(other):
                add(head, matched.by_item[other][0], "adaptation", "wikidata")
    return sorted(out.values(), key=lambda r: (r.from_, r.to, r.kind))


def franchises(specs: list[FranchiseSpec], ex: Extracted, matched: Matched) -> tuple[list[Franchise], list[FranchiseWork]]:
    records: list[Franchise] = []
    links: list[FranchiseWork] = []
    for spec in specs:
        key = f"franchise:{spec.slug}"
        provenance = []
        description = spec.description
        if spec.wikidata and spec.slug in ex.franchise_info:
            _, _, fetched_at = ex.franchise_info[spec.slug]
            provenance.append(Provenance(source="wikidata", source_id=spec.wikidata, licence=wikidata.LICENCE, fetched_at=fetched_at, fields=["works"]))
        work_keys = [k for qid, keys in matched.by_item.items() if spec.slug in ex.franchises.get(qid, set()) for k in keys]
        ordered = sorted({k: matched.works[k] for k in work_keys if k in matched.works}.values(), key=lambda w: (w.release_date or "9999-12-31", w.title))
        records.append(Franchise(key=key, slug=spec.slug, name=spec.name, description=description, provenance=provenance))
        links.extend(FranchiseWork(franchise=key, work=w.key, position=i) for i, w in enumerate(ordered))
    return records, links
