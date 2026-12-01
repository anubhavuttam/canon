"""Open Library: books, and manga / light-novel volumes by ISBN.

Use the monthly dumps (openlibrary.org/developers/dumps), not the API, for bulk loads. For the few
hundred works linked from Wikidata (P648) the API is fine: 1 req/s, or 3 req/s with a User-Agent
that includes a contact (CANON_CONTACT), so calls are spaced 0.5 s apart.
Covers are stored as covers.openlibrary.org URLs only.
"""

from __future__ import annotations

from dataclasses import dataclass

from ..http import Fetcher

SOURCE = "openlibrary"
LICENCE = "Open Library (no rights asserted)"
API = "https://openlibrary.org"


@dataclass
class OLWork:
    key: str  # OL…W
    description: str | None
    cover: str | None
    pages: int | None
    fetched_at: str


def _text(value) -> str | None:
    if isinstance(value, dict):
        value = value.get("value")
    return value.strip() if isinstance(value, str) and value.strip() else None


def cover_url(cover_id: int) -> str:
    return f"https://covers.openlibrary.org/b/id/{cover_id}-L.jpg"


def work(fetcher: Fetcher, olid: str) -> OLWork | None:
    """Accepts a work (OL…W) or edition (OL…M) ID; editions are followed to their work."""
    pages = None
    if olid.endswith("M"):
        res = fetcher.get(SOURCE, f"{API}/books/{olid}.json", min_interval=0.5)
        if not res.data:
            return None
        pages = res.data.get("number_of_pages")
        edition_covers = [c for c in res.data.get("covers", []) if isinstance(c, int) and c > 0]
        works = res.data.get("works") or []
        if not works:
            return OLWork(olid, None, cover_url(edition_covers[0]) if edition_covers else None, pages, res.fetched_at)
        olid = works[0]["key"].rsplit("/", 1)[-1]
    elif not olid.endswith("W"):
        return None  # author or other record
    res = fetcher.get(SOURCE, f"{API}/works/{olid}.json", min_interval=0.5)
    if not res.data:
        return None
    covers = [c for c in res.data.get("covers", []) if isinstance(c, int) and c > 0]
    return OLWork(olid, _text(res.data.get("description")), cover_url(covers[0]) if covers else None, pages, res.fetched_at)
