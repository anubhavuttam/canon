"""English Wikipedia: a short synopsis when no other source has one.

Licence: CC BY-SA 4.0 (text). The page summary API is allowed with a descriptive User-Agent.
Only the opening sentences are used, and only when TVmaze, Open Library, TMDB or IGDB give nothing.
Images are not used: most film and game posters on Wikipedia are non-free.
"""

from __future__ import annotations

from dataclasses import dataclass
from urllib.parse import quote

from ..http import Fetcher

SOURCE = "wikipedia"
LICENCE = "CC-BY-SA-4.0"
API = "https://en.wikipedia.org/api/rest_v1/page/summary/"


@dataclass
class Summary:
    title: str
    extract: str | None
    url: str
    fetched_at: str


def summary(fetcher: Fetcher, title: str) -> Summary | None:
    res = fetcher.get(SOURCE, API + quote(title, safe=""), params={"redirect": "true"}, min_interval=0.2)
    data = res.data
    if not data or data.get("type") == "disambiguation":
        return None
    url = data.get("content_urls", {}).get("desktop", {}).get("page") or f"https://en.wikipedia.org/wiki/{quote(title)}"
    return Summary(title=data.get("title", title), extract=data.get("extract") or None, url=url, fetched_at=res.fetched_at)
