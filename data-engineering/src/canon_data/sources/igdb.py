"""IGDB: game covers and summaries (optional; runs only when IGDB_CLIENT_ID and IGDB_CLIENT_SECRET are set).

Free for non-commercial use (Twitch Developer agreement); commercial use needs a partnership.
Auth: Twitch client-credentials OAuth. Rate limit: 4 requests/s, at most 8 open requests.
Games are found by the IGDB slug stored on their Wikidata item (P5794), never by title.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import UTC, datetime

import httpx

from ..http import Fetcher

SOURCE = "igdb"
LICENCE = "IGDB / Twitch Developer agreement (non-commercial)"
API = "https://api.igdb.com/v4"
TOKEN_URL = "https://id.twitch.tv/oauth2/token"
COVERS = "https://images.igdb.com/igdb/image/upload/t_cover_big/{}.jpg"


@dataclass
class Game:
    slug: str
    summary: str | None
    cover: str | None
    first_release: str | None
    fetched_at: str


def enabled() -> bool:
    return bool(os.environ.get("IGDB_CLIENT_ID") and os.environ.get("IGDB_CLIENT_SECRET"))


def _token(client: httpx.Client) -> str:
    res = client.post(
        TOKEN_URL,
        params={
            "client_id": os.environ["IGDB_CLIENT_ID"],
            "client_secret": os.environ["IGDB_CLIENT_SECRET"],
            "grant_type": "client_credentials",
        },
    )
    res.raise_for_status()
    return res.json()["access_token"]


def games(fetcher: Fetcher, slugs: list[str]) -> dict[str, Game]:
    """Looks games up by slug, up to 100 per request."""
    if not slugs:
        return {}
    token: list[str] = []

    def auth() -> dict[str, str]:
        # Fetched once, and only if something isn't already cached.
        if not token:
            token.append(_token(fetcher.client))
        return {"Authorization": f"Bearer {token[0]}"}

    out: dict[str, Game] = {}
    unique = sorted(set(slugs))
    for i in range(0, len(unique), 100):
        batch = unique[i : i + 100]
        quoted = ",".join(f'"{s}"' for s in batch)
        query = f"fields slug,summary,cover.image_id,first_release_date; where slug = ({quoted}); limit 100;"
        res = fetcher.request(
            SOURCE,
            f"{API}/games",
            method="POST",
            data=query,
            headers={"Client-ID": os.environ["IGDB_CLIENT_ID"], "Accept": "application/json"},
            lazy_headers=auth,
            min_interval=0.3,
        )
        for g in res.data or []:
            cover = (g.get("cover") or {}).get("image_id")
            released = g.get("first_release_date")
            out[g["slug"]] = Game(
                slug=g["slug"],
                summary=g.get("summary") or None,
                cover=COVERS.format(cover) if cover else None,
                first_release=datetime.fromtimestamp(released, UTC).date().isoformat() if released else None,
                fetched_at=res.fetched_at,
            )
    return out
