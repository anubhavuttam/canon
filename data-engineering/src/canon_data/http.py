"""HTTP for every source: polite pacing, retries on 429/5xx, and a raw response cache.

Every response is saved untouched under data/raw/<source>/ with its URL and fetch time, so a rerun
reads from disk instead of calling the source again, and any record can be traced to what was fetched.
"""

from __future__ import annotations

import hashlib
import json
import time
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from collections.abc import Callable
from pathlib import Path
from typing import Any

import httpx

from .config import RAW, user_agent


class FetchError(RuntimeError):
    pass


@dataclass
class Response:
    data: Any  # parsed JSON, or None for a 404
    fetched_at: str  # ISO 8601, UTC
    from_cache: bool


def _now() -> datetime:
    return datetime.now(UTC)


class Fetcher:
    """GET/POST JSON with a per-source minimum interval, retries and a disk cache.

    `secret_params` (API keys) are sent but never stored or used in the cache key.
    `offline=True` serves only from the cache and fails on a miss (used by tests and reruns).
    """

    def __init__(
        self,
        cache_dir: Path = RAW,
        *,
        client: httpx.Client | None = None,
        offline: bool = False,
        max_age: timedelta = timedelta(days=30),
        max_retries: int = 6,
        max_wait: float = 120.0,
        sleep=time.sleep,
    ) -> None:
        self.cache_dir = cache_dir
        self.client = client or httpx.Client(timeout=60, follow_redirects=True)
        self.offline = offline
        self.max_age = max_age
        self.max_retries = max_retries
        self.max_wait = max_wait
        self.sleep = sleep
        self._last_call: dict[str, float] = {}
        self.stats: dict[str, dict[str, int]] = {}

    def _count(self, source: str, key: str) -> None:
        self.stats.setdefault(source, {"live": 0, "cached": 0, "retries": 0})[key] += 1

    def _cache_path(self, source: str, key: str) -> Path:
        return self.cache_dir / source / key[:2] / f"{key}.json"

    def request(
        self,
        source: str,
        url: str,
        *,
        method: str = "GET",
        params: dict[str, Any] | None = None,
        data: dict[str, Any] | str | None = None,
        headers: dict[str, str] | None = None,
        secret_params: dict[str, Any] | None = None,
        lazy_headers: Callable[[], dict[str, str]] | None = None,
        min_interval: float = 1.0,
        cache: bool = True,
    ) -> Response:
        """`lazy_headers` (e.g. an OAuth token) is called only when a live request is made."""
        params = params or {}
        body = data if isinstance(data, str) else json.dumps(data, sort_keys=True) if data is not None else ""
        key = hashlib.sha256(json.dumps([method, url, sorted(params.items()), body]).encode()).hexdigest()
        path = self._cache_path(source, key)

        if cache and path.exists():
            saved = json.loads(path.read_text(encoding="utf-8"))
            fresh = _now() - datetime.fromisoformat(saved["fetched_at"]) < self.max_age
            if fresh or self.offline:
                self._count(source, "cached")
                return Response(saved["body"], saved["fetched_at"], True)
        if self.offline:
            raise FetchError(f"offline and not cached: {method} {url} {params}")

        all_headers = {"User-Agent": user_agent(), "Accept": "application/json", **(headers or {}), **(lazy_headers() if lazy_headers else {})}
        for attempt in range(self.max_retries):
            wait = self._last_call.get(source, 0) + min_interval - time.monotonic()
            if wait > 0:
                self.sleep(wait)
            self._last_call[source] = time.monotonic()
            try:
                res = self.client.request(
                    method,
                    url,
                    params={**params, **(secret_params or {})},
                    content=body.encode() if isinstance(data, str) else None,
                    data=data if isinstance(data, dict) else None,
                    headers=all_headers,
                )
            except httpx.TransportError as e:
                retry_in, reason = min(2**attempt * 2, self.max_wait), f"{type(e).__name__}: {e}"
            else:
                if res.status_code == 404:
                    body_json = None
                    break
                if res.status_code == 429 or res.status_code >= 500:
                    after = res.headers.get("Retry-After", "")
                    retry_in = min(float(after) if after.isdigit() else 2**attempt * 2, self.max_wait)
                    reason = f"HTTP {res.status_code}"
                else:
                    if res.status_code >= 400:
                        raise FetchError(f"{method} {url}: HTTP {res.status_code} {res.text[:200]}")
                    body_json = res.json()
                    break
            self._count(source, "retries")
            if attempt == self.max_retries - 1:
                raise FetchError(f"{method} {url}: gave up after {self.max_retries} tries ({reason})")
            self.sleep(retry_in)

        fetched_at = _now().isoformat(timespec="seconds")
        self._count(source, "live")
        if cache:
            path.parent.mkdir(parents=True, exist_ok=True)
            record = {"source": source, "method": method, "url": url, "params": params, "fetched_at": fetched_at, "body": body_json}
            path.write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
        return Response(body_json, fetched_at, False)

    def get(self, source: str, url: str, **kwargs) -> Response:
        return self.request(source, url, **kwargs)
