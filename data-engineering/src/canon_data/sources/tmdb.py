"""TMDB: film posters and overviews (optional; runs only when TMDB_API_KEY is set).

Free for non-commercial use only; commercial use needs a written agreement with TMDB.
Attribution: TMDB logo + "This product uses the TMDB API but is not endorsed or certified by TMDB."
Terms not yet verified first-hand: check https://www.themoviedb.org/api-terms-of-use.
Films are found by the TMDB ID stored on their Wikidata item (P4947), never by title.
"""

from __future__ import annotations

import os
from dataclasses import dataclass

from ..http import Fetcher

SOURCE = "tmdb"
LICENCE = "TMDB API terms (non-commercial)"
API = "https://api.themoviedb.org/3"
IMAGES = "https://image.tmdb.org/t/p/w500"


@dataclass
class Movie:
    id: str
    overview: str | None
    poster: str | None
    release_date: str | None
    fetched_at: str


def enabled() -> bool:
    return bool(os.environ.get("TMDB_API_KEY"))


def movie(fetcher: Fetcher, tmdb_id: str) -> Movie | None:
    res = fetcher.get(
        SOURCE,
        f"{API}/movie/{tmdb_id}",
        params={"language": "en-US"},
        secret_params={"api_key": os.environ["TMDB_API_KEY"]},
        min_interval=0.1,
    )
    data = res.data
    if not data:
        return None
    poster = data.get("poster_path")
    return Movie(
        id=str(data["id"]),
        overview=data.get("overview") or None,
        poster=f"{IMAGES}{poster}" if poster else None,
        release_date=data.get("release_date") or None,
        fetched_at=res.fetched_at,
    )
