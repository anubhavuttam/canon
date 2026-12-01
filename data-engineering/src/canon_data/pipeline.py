"""The whole run: extract → clean → match → franchise → quality gate → load."""

from __future__ import annotations

from collections import Counter
from datetime import UTC, datetime
from pathlib import Path

from .config import OUT, FranchiseSpec
from .extract import extract
from .franchise import franchises, relations
from .http import Fetcher
from .load import previous_report, write_bundle
from .match import build_works
from .models import Bundle, SourceInfo
from .quality import row_counts, run_gate
from .sources import igdb, openlibrary, tmdb, tvmaze, wikidata, wikipedia

SOURCES = [
    SourceInfo(source="wikidata", licence=wikidata.LICENCE, url="https://www.wikidata.org"),
    SourceInfo(source="tvmaze", licence=tvmaze.LICENCE, url="https://www.tvmaze.com", attribution="TV data and images from TVmaze"),
    SourceInfo(source="openlibrary", licence=openlibrary.LICENCE, url="https://openlibrary.org", attribution="Book data and covers from Open Library"),
    SourceInfo(source="wikipedia", licence=wikipedia.LICENCE, url="https://en.wikipedia.org", attribution="Synopses from Wikipedia"),
    SourceInfo(
        source="tmdb",
        licence=tmdb.LICENCE,
        url="https://www.themoviedb.org",
        attribution="This product uses the TMDB API but is not endorsed or certified by TMDB.",
    ),
    SourceInfo(source="igdb", licence=igdb.LICENCE, url="https://www.igdb.com", attribution="Game data from IGDB"),
]


class GateFailed(RuntimeError):
    def __init__(self, report: dict, path: Path | None):
        super().__init__("quality gate failed")
        self.report = report
        self.path = path


def run(
    specs: list[FranchiseSpec],
    fetcher: Fetcher,
    *,
    out_dir: Path = OUT,
    accept_drift: bool = False,
    now: datetime | None = None,
    log=print,
) -> tuple[Bundle, Path]:
    now = now or datetime.now(UTC)
    run_id = now.strftime("%Y%m%dT%H%M%SZ")
    log(f"run {run_id}: {len(specs)} franchises")

    log("extract: Wikidata members")
    ex = extract(fetcher, specs, log=log)
    log("match: works, seasons and enrichment")
    matched = build_works(fetcher, ex, log=log)
    log("franchise: relations and positions")
    rels = relations(ex, matched)
    fr, fw = franchises(specs, ex, matched)

    slugs = [s.slug for s in specs]
    prev = previous_report(slugs, out_dir, before=run_id)
    gate = run_gate(list(matched.works.values()), fr, fw, rels, prev.get("rowsBySource") if prev else None, accept_drift)
    kept = {w.key for w in gate.works}
    rejects = ex.rejects + matched.rejects + gate.rejects

    used_sources = {p.source for w in gate.works for p in w.provenance} | {"wikidata"}
    report = {
        "runId": run_id,
        "franchises": slugs,
        "passed": gate.passed,
        "checks": gate.checks,
        "works": len(gate.works),
        "worksByType": dict(sorted(Counter(w.type for w in gate.works).items())),
        "withCover": sum(1 for w in gate.works if w.cover_url),
        "withSynopsis": sum(1 for w in gate.works if w.synopsis),
        "rowsBySource": row_counts(gate.works),
        "worksByFranchise": dict(Counter(x.franchise.removeprefix("franchise:") for x in fw if x.work in kept)),
        "relations": len([r for r in rels if r.from_ in kept and r.to in kept]),
        "matchesByMethod": dict(matched.methods),
        "rejects": len(rejects),
        "rejectsByReason": dict(Counter(r.reason.split(":")[0] for r in rejects).most_common()),
        "skipped": ex.skipped,
        "requests": fetcher.stats,
        "optionalSources": {"tmdb": tmdb.enabled(), "igdb": igdb.enabled()},
    }
    bundle = Bundle(
        run_id=run_id,
        generated_at=now.isoformat(timespec="seconds"),
        sources=[s for s in SOURCES if s.source in used_sources],
        franchises=fr,
        works=sorted(gate.works, key=lambda w: w.key),
        franchise_works=[x for x in fw if x.work in kept],
        relations=[r for r in rels if r.from_ in kept and r.to in kept],
        rejects=rejects,
        report=report,
    )
    if not gate.passed:
        # The report is still written so the failure can be read, but there is no bundle to import.
        run_dir = out_dir / run_id
        run_dir.mkdir(parents=True, exist_ok=True)
        import json

        (run_dir / "report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
        raise GateFailed(report, run_dir / "report.json")
    path = write_bundle(bundle, out_dir)
    return bundle, path
