import json
from pathlib import Path

import httpx
import pytest

from canon_data.http import FetchError, Fetcher


def make(tmp_path: Path, handler, **kw) -> tuple[Fetcher, list[float]]:
    waits: list[float] = []
    f = Fetcher(cache_dir=tmp_path, client=httpx.Client(transport=httpx.MockTransport(handler)), sleep=waits.append, **kw)
    return f, waits


def test_caches_responses_and_never_stores_secrets(tmp_path: Path):
    calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        return httpx.Response(200, json={"ok": True})

    f, _ = make(tmp_path, handler)
    first = f.get("src", "https://example.test/a", params={"q": "1"}, secret_params={"api_key": "SECRET"})
    second = f.get("src", "https://example.test/a", params={"q": "1"}, secret_params={"api_key": "SECRET"})
    assert first.data == second.data == {"ok": True}
    assert (first.from_cache, second.from_cache) == (False, True)
    assert len(calls) == 1 and "api_key=SECRET" in calls[0]
    saved = "".join(p.read_text(encoding="utf-8") for p in tmp_path.rglob("*.json"))
    assert "SECRET" not in saved and json.loads(saved)["url"] == "https://example.test/a"


def test_retries_429_and_5xx_honouring_retry_after(tmp_path: Path):
    answers = iter([httpx.Response(429, headers={"Retry-After": "7"}), httpx.Response(503), httpx.Response(200, json=[1])])
    f, waits = make(tmp_path, lambda r: next(answers))
    assert f.get("src", "https://example.test/b", min_interval=0).data == [1]
    assert 7.0 in waits
    assert f.stats["src"]["retries"] == 2


def test_gives_up_after_max_retries_and_treats_404_as_missing(tmp_path: Path):
    f, _ = make(tmp_path, lambda r: httpx.Response(500), max_retries=3)
    with pytest.raises(FetchError):
        f.get("src", "https://example.test/c", min_interval=0)
    g, _ = make(tmp_path / "g", lambda r: httpx.Response(404))
    assert g.get("src", "https://example.test/d", min_interval=0).data is None


def test_offline_mode_only_reads_the_cache(tmp_path: Path):
    f = Fetcher(cache_dir=tmp_path, offline=True)
    with pytest.raises(FetchError, match="offline"):
        f.get("src", "https://example.test/e")
