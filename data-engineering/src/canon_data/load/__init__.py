"""Load: write the checked catalogue bundle for backend/db to stage and promote.

Output: data/out/<run_id>/catalogue.json (the bundle) and report.json. `pnpm db:import` reads the
newest bundle, upserts it into the Postgres `staging` schema and promotes it into the product tables
in one transaction. (The local database is embedded Postgres inside Node, which Python can't open,
so the database side does the writing.)
"""

from __future__ import annotations

import json
from pathlib import Path

from ..config import OUT
from ..models import Bundle


def write_bundle(bundle: Bundle, out_dir: Path = OUT) -> Path:
    run_dir = out_dir / bundle.run_id
    run_dir.mkdir(parents=True, exist_ok=True)
    path = run_dir / "catalogue.json"
    path.write_text(bundle.model_dump_json(by_alias=True, indent=1), encoding="utf-8")
    (run_dir / "report.json").write_text(json.dumps(bundle.report, indent=2, ensure_ascii=False), encoding="utf-8")
    return path


def previous_report(franchise_slugs: list[str], out_dir: Path = OUT, before: str | None = None) -> dict | None:
    """The newest earlier report for the same franchise list (for the row-count drift check)."""
    if not out_dir.exists():
        return None
    for run_dir in sorted((p for p in out_dir.iterdir() if p.is_dir()), reverse=True):
        if before and run_dir.name >= before:
            continue
        report_path = run_dir / "report.json"
        if not report_path.exists():
            continue
        report = json.loads(report_path.read_text(encoding="utf-8"))
        if report.get("franchises") == franchise_slugs and report.get("passed"):
            return report
    return None
