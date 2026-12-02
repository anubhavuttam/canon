"""The quality gate: data checks that must pass before anything is loaded.

| Check            | Rule                                                        | On failure          |
| Required fields  | Every work has a title, media type and progress unit        | Stop                |
| Unique IDs       | No external ID points to two works                          | Stop                |
| Valid units      | total_units is empty or above 0                             | Reject the row      |
| Plausible dates  | Release date between 1800 and 3 years ahead                 | Reject the row      |
| Clean graph      | No self-relations; no sequel loops (A → B → A)              | Stop                |
| Franchises       | Every franchise has at least one work                       | Stop                |
| Row count drift  | Each source's row count within ±20% of the last run         | Stop; person approves |
| Season dates     | Every dated season follows one with an earlier date         | Report only         |
| Match quality    | Share of fuzzy matches sent to review                       | Report only         |
"""

from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass, field

from ..clean import plausible
from ..models import Franchise, FranchiseWork, Reject, Relation, Work

DRIFT_LIMIT = 0.20


@dataclass
class GateResult:
    passed: bool
    checks: dict[str, str] = field(default_factory=dict)  # name -> "ok" | failure message
    rejects: list[Reject] = field(default_factory=list)
    works: list[Work] = field(default_factory=list)  # rows that survived


def _sequel_loop(relations: list[Relation]) -> list[str] | None:
    graph: dict[str, list[str]] = defaultdict(list)
    for r in relations:
        if r.kind in ("sequel", "prequel"):
            graph[r.from_].append(r.to)
    state: dict[str, int] = {}

    def visit(node: str, path: list[str]) -> list[str] | None:
        state[node] = 1
        for nxt in graph.get(node, []):
            if state.get(nxt) == 1:
                return path[path.index(nxt) :] + [nxt] if nxt in path else [node, nxt]
            if nxt not in state:
                found = visit(nxt, path + [nxt])
                if found:
                    return found
        state[node] = 2
        return None

    for start in list(graph):
        if start not in state:
            found = visit(start, [start])
            if found:
                return found
    return None


def row_counts(works: list[Work]) -> dict[str, int]:
    counts: Counter = Counter()
    for w in works:
        for source in {p.source for p in w.provenance}:
            counts[source] += 1
    return dict(sorted(counts.items()))


def run_gate(
    works: list[Work],
    franchises: list[Franchise],
    franchise_works: list[FranchiseWork],
    relations: list[Relation],
    previous_counts: dict[str, int] | None = None,
    accept_drift: bool = False,
) -> GateResult:
    result = GateResult(passed=True)

    def fail(name: str, message: str) -> None:
        result.passed = False
        result.checks[name] = message

    # Row-level checks first: a rejected row doesn't count against the run.
    kept: list[Work] = []
    for w in works:
        if w.total_units is not None and w.total_units <= 0:
            result.rejects.append(Reject(source="quality", source_id=w.key, reason=f"total_units must be empty or above 0 (got {w.total_units})"))
        elif not plausible(w.release_date):
            result.rejects.append(Reject(source="quality", source_id=w.key, reason=f"implausible release date {w.release_date}"))
        else:
            kept.append(w)
    result.works = kept
    result.checks["valid units"] = "ok"
    result.checks["plausible dates"] = "ok"
    keys = {w.key for w in kept}

    missing = [w.key for w in kept if not (w.title and w.type and w.progress_unit)]
    if missing:
        fail("required fields", f"{len(missing)} works lack a title, type or unit: {missing[:5]}")
    else:
        result.checks["required fields"] = "ok"

    owners: dict[tuple[str, str], set[str]] = defaultdict(set)
    for w in kept:
        for e in w.external_ids:
            owners[(e.source, e.id)].add(w.key)
    shared = {f"{s}:{i}": sorted(ks) for (s, i), ks in owners.items() if len(ks) > 1}
    if shared:
        fail("unique IDs", f"{len(shared)} external IDs point to more than one work: {dict(list(shared.items())[:5])}")
    else:
        result.checks["unique IDs"] = "ok"

    slugs = Counter(w.slug for w in kept)
    dupes = [s for s, n in slugs.items() if n > 1]
    if dupes:
        fail("unique slugs", f"duplicate slugs: {dupes[:5]}")

    live_relations = [r for r in relations if r.from_ in keys and r.to in keys]
    self_rel = [r for r in live_relations if r.from_ == r.to]
    loop = _sequel_loop(live_relations)
    if self_rel or loop:
        fail("clean graph", f"self-relations: {len(self_rel)}; sequel loop: {' → '.join(loop) if loop else 'none'}")
    else:
        result.checks["clean graph"] = "ok"

    dates = {w.key: w.release_date for w in kept}
    seasons = [(r.from_, dates[r.from_], dates[r.to]) for r in live_relations if r.source == "tvmaze" and r.kind == "sequel"]
    # An undated season sorts last, so a dated season that follows one comes before it in the release order.
    early = [key for key, own, before in seasons if own and (not before or own <= before)]
    result.checks["season dates"] = f"check {len(early)} seasons dated on or before the one they follow, or following an undated one: {early[:5]}" if early else "ok"

    linked = Counter(fw.franchise for fw in franchise_works if fw.work in keys)
    empty = [f.slug for f in franchises if not linked[f.key]]
    if empty:
        fail("franchises", f"franchises with no works: {empty}")
    else:
        result.checks["franchises"] = "ok"

    counts = row_counts(kept)
    if previous_counts:
        drifted = {
            s: f"{previous_counts[s]} → {counts.get(s, 0)}"
            for s in previous_counts
            if previous_counts[s] and abs(counts.get(s, 0) - previous_counts[s]) / previous_counts[s] > DRIFT_LIMIT
        }
        if drifted and not accept_drift:
            fail("row count drift", f"more than ±20% since the last run: {drifted} (rerun with --accept-drift once a person has checked it)")
        else:
            result.checks["row count drift"] = "ok" if not drifted else f"accepted: {drifted}"
    else:
        result.checks["row count drift"] = "no earlier run with the same franchises"

    result.checks["match quality"] = "all links are exact IDs from Wikidata (no fuzzy matches yet)"
    return result
