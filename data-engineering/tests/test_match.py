from pathlib import Path

import httpx

from canon_data.http import Fetcher
from canon_data.match import _season_title
from canon_data.sources import tvmaze


def season(number: int, name: str | None) -> tvmaze.Season:
    return tvmaze.Season(id=number, number=number, name=name, episodes=None, premiere=None, summary=None, image=None)


def test_season_titles():
    assert _season_title("Fallout", season(1, ""), only_one=False) == "Fallout: Season 1"
    assert _season_title("Avatar: The Last Airbender", season(1, "Book One: Water"), only_one=False) == "Avatar: The Last Airbender: Book One: Water"
    # Episode ranges are not names.
    assert _season_title("One Piece", season(3, "#53 - #94"), only_one=False) == "One Piece: Season 3"
    assert _season_title("One Piece", season(29, "#1156 -"), only_one=False) == "One Piece: Season 29"
    # A season name that repeats the show's title isn't doubled.
    assert _season_title("Jujutsu Kaisen", season(3, "Jujutsu Kaisen: The Culling Game"), only_one=False) == "Jujutsu Kaisen: The Culling Game"
    # A show with one season keeps the show's own title.
    assert _season_title("Chainsaw Man", season(1, "Season 1"), only_one=True) == "Chainsaw Man"


def test_counts_episodes_when_tvmaze_has_no_episode_order(tmp_path: Path):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/shows/7":
            seasons = [
                {"id": 71, "number": 1, "episodeOrder": None, "premiereDate": "2023-10-07"},
                {"id": 72, "number": 2, "episodeOrder": None, "premiereDate": "2099-01-01"},
            ]
            return httpx.Response(200, json={"id": 7, "name": "Show", "_embedded": {"seasons": seasons}})
        if request.url.path == "/seasons/71/episodes":
            return httpx.Response(200, json=[{"type": "regular"}] * 12 + [{"type": "significant_special"}])
        raise AssertionError(request.url)

    f = Fetcher(cache_dir=tmp_path, client=httpx.Client(transport=httpx.MockTransport(handler)), sleep=lambda s: None)
    show = tvmaze.show(f, 7, today="2026-12-01")
    assert [s.episodes for s in show.seasons] == [12, None]  # an unaired season isn't counted


def test_checks_the_episode_list_of_undated_seasons_only_when_the_show_has_ended(tmp_path: Path):
    def show(status: str) -> tvmaze.Show:
        def handler(request: httpx.Request) -> httpx.Response:
            if request.url.path == "/shows/8":
                seasons = [
                    {"id": 81, "number": 1, "episodeOrder": 10, "premiereDate": "2001-01-01"},
                    {"id": 82, "number": 2, "episodeOrder": 18, "premiereDate": None},
                    {"id": 83, "number": 3, "episodeOrder": None, "premiereDate": None},
                ]
                return httpx.Response(200, json={"id": 8, "name": "Show", "status": status, "_embedded": {"seasons": seasons}})
            assert status == "Ended", request.url
            return httpx.Response(200, json={"/seasons/82/episodes": [{"type": "insignificant_special"}], "/seasons/83/episodes": [{"type": "regular"}] * 6}[request.url.path])

        f = Fetcher(cache_dir=tmp_path / status, client=httpx.Client(transport=httpx.MockTransport(handler)), sleep=lambda s: None)
        return tvmaze.show(f, 8, today="2026-12-01")

    assert [(s.episodes, s.listed) for s in show("Ended").seasons] == [(10, None), (18, None), (6, 6)]
    assert [(s.episodes, s.listed) for s in show("Running").seasons] == [(10, None), (18, None), (None, None)]
