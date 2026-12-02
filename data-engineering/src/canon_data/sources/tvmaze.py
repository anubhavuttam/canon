"""TVmaze: TV series and anime series, with their seasons.

Licence: CC BY-SA 4.0 (any purpose, including commercial). Link back to TVmaze; ShareAlike applies.
Rate limit: at least 20 calls per 10 seconds per IP, so calls are spaced 0.5 s apart.
Images are stored as URLs only (phase 1 rule: nothing is copied until per-source image rules are confirmed).
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from ..http import Fetcher

SOURCE = "tvmaze"
LICENCE = "CC-BY-SA-4.0"
API = "https://api.tvmaze.com"


@dataclass
class Season:
    id: int
    number: int
    name: str | None
    episodes: int | None
    premiere: str | None
    summary: str | None
    image: str | None
    # Regular episodes listed. Only looked up for undated seasons of an ended show, to tell whether they aired.
    listed: int | None = None


@dataclass
class Show:
    id: int
    name: str
    summary: str | None
    image: str | None
    premiered: str | None
    language: str | None
    ended: bool
    seasons: list[Season]
    url: str
    fetched_at: str


def _image(obj: dict | None) -> str | None:
    if not obj:
        return None
    return obj.get("original") or obj.get("medium")


def count_episodes(fetcher: Fetcher, season_id: int) -> int | None:
    """Regular episodes listed for a season, or None if there are none. Specials don't count."""
    res = fetcher.get(SOURCE, f"{API}/seasons/{season_id}/episodes", min_interval=0.5)
    regular = [e for e in res.data or [] if e.get("type", "regular") == "regular"]
    return len(regular) or None


def show(fetcher: Fetcher, show_id: str | int, today: str | None = None) -> Show | None:
    res = fetcher.get(SOURCE, f"{API}/shows/{show_id}", params={"embed": "seasons"}, min_interval=0.5)
    data = res.data
    if not data:
        return None
    seasons = [
        Season(
            id=s["id"],
            number=s["number"],
            name=s.get("name") or None,
            episodes=s.get("episodeOrder"),
            premiere=s.get("premiereDate"),
            summary=s.get("summary"),
            image=_image(s.get("image")),
        )
        for s in data.get("_embedded", {}).get("seasons", [])
        if s.get("number") is not None
    ]
    ended = data.get("status") == "Ended"
    # Seasons that have started but have no episode order get a count from their episode list.
    today = today or date.today().isoformat()
    for season in seasons:
        if ended and not season.premiere:
            season.listed = count_episodes(fetcher, season.id)
            season.episodes = season.episodes or season.listed
        elif season.episodes is None and season.premiere and season.premiere <= today:
            season.episodes = count_episodes(fetcher, season.id)
    return Show(
        id=data["id"],
        name=data["name"],
        summary=data.get("summary"),
        image=_image(data.get("image")),
        premiered=data.get("premiered"),
        language=data.get("language"),
        ended=ended,
        seasons=sorted(seasons, key=lambda s: s.number),
        url=data.get("url") or f"https://www.tvmaze.com/shows/{show_id}",
        fetched_at=res.fetched_at,
    )
