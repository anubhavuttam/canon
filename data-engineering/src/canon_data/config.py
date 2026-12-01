"""Paths, settings and the franchise list."""

from __future__ import annotations

import os
import tomllib
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]  # data-engineering/
REPO = ROOT.parent
DATA = ROOT / "data"
RAW = DATA / "raw"
OUT = DATA / "out"
FRANCHISES_FILE = ROOT / "franchises.toml"


def load_env(path: Path = REPO / ".env") -> None:
    """Read KEY=value lines from the repo's .env without overriding variables already set."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def user_agent() -> str:
    """Wikimedia and Open Library ask for a contact in the User-Agent: set CANON_CONTACT (a URL or email)."""
    contact = os.environ.get("CANON_CONTACT", "").strip()
    return f"canon-data/0.1 (catalogue importer{'; ' + contact if contact else ''})"


@dataclass(frozen=True)
class FranchiseSpec:
    """One franchise to import, from franchises.toml."""

    slug: str
    name: str
    # The Wikidata "media franchise" item. Works with P8345 (media franchise) = this item are members,
    # and so are the works in any series (P179) that has it.
    wikidata: str | None = None
    # Extra series (P179 targets) whose works belong here, for franchises Wikidata links poorly.
    series: tuple[str, ...] = ()
    # Extra works to include, and works to leave out.
    items: tuple[str, ...] = ()
    exclude: tuple[str, ...] = ()
    # Works with fewer Wikipedia/Wikimedia sitelinks than this are left out (a rough popularity filter).
    min_sitelinks: int = 3
    description: str | None = None
    extra: dict = field(default_factory=dict)


def load_franchises(path: Path = FRANCHISES_FILE) -> list[FranchiseSpec]:
    with path.open("rb") as f:
        data = tomllib.load(f)
    defaults = data.get("defaults", {})
    specs = []
    for raw in data["franchise"]:
        merged = {**defaults, **raw}
        known = {k: merged.pop(k) for k in list(merged) if k in FranchiseSpec.__dataclass_fields__ and k != "extra"}
        for key in ("series", "items", "exclude"):
            if key in known:
                known[key] = tuple(known[key])
        specs.append(FranchiseSpec(**known, extra=merged))
    slugs = [s.slug for s in specs]
    if len(slugs) != len(set(slugs)):
        raise ValueError("franchises.toml: every slug must be unique")
    for s in specs:
        if not (s.wikidata or s.series or s.items):
            raise ValueError(f"franchises.toml: {s.slug} needs wikidata, series or items")
    return specs
