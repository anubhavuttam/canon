"""The whole pipeline, offline: every source is answered by a fake HTTP transport."""

import json
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import parse_qs

import httpx
import pytest

from canon_data.config import FranchiseSpec
from canon_data.http import Fetcher
from canon_data.models import Bundle
from canon_data.pipeline import GateFailed, run

ENTITY = "http://www.wikidata.org/entity/"
PROP = "http://www.wikidata.org/prop/direct/"


def uri(qid: str) -> dict:
    return {"type": "uri", "value": ENTITY + qid}


def lit(value: str, lang: str | None = None) -> dict:
    out = {"type": "literal", "value": value}
    if lang:
        out["xml:lang"] = lang
    return out


# Q10 manga, Q20 anime series (TVmaze 500, based on Q10), Q30 anime film (follows Q20, only a "mul" label),
# Q40 a character, Q50 a board game, Q60 an episode, Q70 an obscure game.
STATEMENTS = [
    ("Q10", "P31", uri("Q21198342")),
    ("Q20", "P31", uri("Q63952888")),
    ("Q20", "P8600", lit("500")),
    ("Q20", "P144", uri("Q10")),
    ("Q30", "P31", uri("Q20650540")),
    ("Q30", "P31", uri("Q11424")),
    ("Q30", "P155", uri("Q20")),
    ("Q40", "P31", uri("Q95074")),
    ("Q50", "P31", uri("Q131436")),
    ("Q60", "P31", uri("Q21191270")),
    ("Q70", "P31", uri("Q7889")),
]
DETAILS = [
    {"w": uri("Q10"), "links": lit("20"), "label": lit("Sample", "en"), "article": {"type": "uri", "value": "https://en.wikipedia.org/wiki/Sample_%28manga%29"}},
    {"w": uri("Q10"), "links": lit("20"), "label": lit("サンプル", "ja")},
    {"w": uri("Q20"), "links": lit("30"), "label": lit("Sample", "en")},
    {"w": uri("Q30"), "links": lit("10"), "label": lit("Sample: The Movie", "mul")},
    {"w": uri("Q70"), "links": lit("1"), "label": lit("Sample Puzzle", "en")},
]
DATES = [
    {"w": uri("Q10"), "dp": lit("P580"), "date": lit("2015-03-01T00:00:00Z"), "prec": lit("11")},
    {"w": uri("Q30"), "dp": lit("P577"), "date": lit("2021-09-01T00:00:00Z"), "prec": lit("11")},
    {"w": uri("Q30"), "dp": lit("P577"), "date": lit("2021-07-01T00:00:00Z"), "prec": lit("11")},
    {"w": uri("Q30"), "dp": lit("P571"), "date": lit("2019-01-01T00:00:00Z"), "prec": lit("9")},
]
TVMAZE = {
    "id": 500,
    "name": "Sample",
    "summary": "<p>A show about samples.</p>",
    "image": {"original": "https://static.tvmaze.com/show.jpg"},
    "premiered": "2018-04-01",
    "language": "Japanese",
    "url": "https://www.tvmaze.com/shows/500/sample",
    "_embedded": {
        "seasons": [
            {"id": 5001, "number": 1, "name": "", "episodeOrder": 12, "premiereDate": "2018-04-01", "summary": None, "image": {"original": "https://static.tvmaze.com/s1.jpg"}},
            {"id": 5002, "number": 2, "name": "", "episodeOrder": 10, "premiereDate": "2020-01-05", "summary": "<p>Season two.</p>", "image": None},
            {"id": 5003, "number": 3, "name": "", "episodeOrder": None, "premiereDate": None, "summary": None, "image": None},
        ]
    },
}


# TVmaze season ID -> its episode list. Only undated seasons of an ended show are looked up in these tests.
EPISODES: dict[str, list[dict]] = {}


def sparql_answer(query: str) -> list[dict]:
    if "SELECT DISTINCT ?w" in query:
        return [{"w": uri(q)} for q in ("Q10", "Q20", "Q30", "Q40", "Q50", "Q60", "Q70")]
    if "VALUES ?p" in query:
        return [{"w": uri(w), "p": {"type": "uri", "value": PROP + p}, "v": v} for w, p, v in STATEMENTS if f"wd:{w} " in query + " "]
    if "wikibase:sitelinks" in query:
        return [r for r in DETAILS if f"wd:{r['w']['value'].rsplit('/', 1)[1]} " in query + " "]
    if "timePrecision" in query:
        return [r for r in DATES if f"wd:{r['w']['value'].rsplit('/', 1)[1]} " in query + " "]
    if "?i rdfs:label ?l" in query:
        names = {"Q95074": "fictional character", "Q131436": "board game"}
        return [{"i": uri(q), "l": lit(n, "en")} for q, n in names.items() if f"wd:{q}" in query]
    if "OPTIONAL { wd:Q1 " in query:
        return [{"label": lit("Sample franchise", "en"), "desc": lit("test franchise", "en")}]
    raise AssertionError(f"unexpected query: {query}")


def handler(request: httpx.Request) -> httpx.Response:
    url = str(request.url)
    if url.startswith("https://query.wikidata.org/sparql"):
        query = parse_qs(request.content.decode())["query"][0]
        return httpx.Response(200, json={"results": {"bindings": sparql_answer(query)}})
    if url.startswith("https://api.tvmaze.com/shows/500"):
        return httpx.Response(200, json=TVMAZE)
    if request.url.path.startswith("/seasons/"):
        return httpx.Response(200, json=EPISODES[request.url.path.split("/")[2]])
    if url.startswith("https://en.wikipedia.org/api/rest_v1/page/summary/Sample%20%28manga%29"):
        return httpx.Response(200, json={"type": "standard", "title": "Sample (manga)", "extract": "Sample is a manga by J. K. Author. It is a test. It has chapters. More text."})
    if url.startswith("https://en.wikipedia.org/api/rest_v1/page/summary/"):
        return httpx.Response(404, json={})
    raise AssertionError(f"unexpected request: {url}")


@pytest.fixture
def fetcher(tmp_path: Path) -> Fetcher:
    return Fetcher(cache_dir=tmp_path / "raw", client=httpx.Client(transport=httpx.MockTransport(handler)), sleep=lambda s: None)


SPEC = [FranchiseSpec(slug="sample", name="Sample", wikidata="Q1")]
NOW = datetime(2026, 1, 2, 3, 4, 5, tzinfo=UTC)


def test_builds_a_checked_bundle(fetcher: Fetcher, tmp_path: Path):
    bundle, path = run(SPEC, fetcher, out_dir=tmp_path / "out", now=NOW, log=lambda *_: None)
    assert path.exists()
    Bundle.model_validate_json(path.read_text(encoding="utf-8"))  # what backend/db will read
    works = {w.key: w for w in bundle.works}

    # The manga: English title, Japanese title kept, start date used when there's no publication date,
    # synopsis from Wikipedia cut to whole sentences.
    manga = works["wikidata:Q10"]
    assert (manga.type, manga.title, manga.slug, manga.progress_unit) == ("manga", "Sample", "sample", "chapter")
    assert [(t.title, t.language) for t in manga.alt_titles] == [("サンプル", "ja")]
    assert (manga.release_date, manga.release_date_precision) == ("2015-03-01", "day")
    assert manga.synopsis == "Sample is a manga by J. K. Author. It is a test. It has chapters."
    assert {p.source for p in manga.provenance} == {"wikidata", "wikipedia"}

    # The anime series is split into its aired TVmaze seasons.
    s1, s2 = works["tvmaze_season:5001"], works["tvmaze_season:5002"]
    assert "tvmaze_season:5003" not in works
    assert (s1.title, s1.total_units, s1.release_date, s1.cover_url) == ("Sample: Season 1", 12, "2018-04-01", "https://static.tvmaze.com/s1.jpg")
    assert s1.synopsis == "A show about samples."
    assert (s2.title, s2.total_units, s2.synopsis, s2.cover_url) == ("Sample: Season 2", 10, "Season two.", "https://static.tvmaze.com/show.jpg")
    assert [e.source for e in s1.external_ids] == ["tvmaze_season"]

    # The film: anime, one sitting, title from the "mul" label, earliest publication date.
    film = works["wikidata:Q30"]
    assert (film.type, film.progress_unit, film.title, film.release_date) == ("anime", "none", "Sample: The Movie", "2021-07-01")

    # Not works, or too obscure: left out. The board game is rejected with its class named.
    assert "wikidata:Q70" not in works and "wikidata:Q40" not in works and "wikidata:Q60" not in works
    assert [(r.source_id, r.reason) for r in bundle.rejects] == [("Q50", "unknown media type: Q131436 (board game)")]

    rels = {(r.from_, r.kind, r.to) for r in bundle.relations}
    assert rels == {
        ("tvmaze_season:5002", "sequel", "tvmaze_season:5001"),
        ("tvmaze_season:5001", "adaptation", "wikidata:Q10"),
        ("wikidata:Q30", "sequel", "tvmaze_season:5002"),
    }
    order = [fw.work for fw in sorted(bundle.franchise_works, key=lambda x: x.position)]
    assert order == ["wikidata:Q10", "tvmaze_season:5001", "tvmaze_season:5002", "wikidata:Q30"]
    assert bundle.report["passed"] is True
    assert {s.source for s in bundle.sources} == {"wikidata", "tvmaze", "wikipedia"}


def test_a_rerun_reads_from_the_cache_and_a_drop_in_rows_stops_it(fetcher: Fetcher, tmp_path: Path):
    out = tmp_path / "out"
    run(SPEC, fetcher, out_dir=out, now=NOW, log=lambda *_: None)
    offline = Fetcher(cache_dir=tmp_path / "raw", offline=True, sleep=lambda s: None)
    bundle, _ = run(SPEC, offline, out_dir=out, now=NOW.replace(hour=4), log=lambda *_: None)
    assert offline.stats["wikidata"]["live"] == 0
    assert len(bundle.works) == 4

    # Pretend the previous run had far more Wikipedia rows: the gate stops until a person accepts it.
    report_path = sorted(out.glob("*/report.json"))[-1]
    report = json.loads(report_path.read_text(encoding="utf-8"))
    report["rowsBySource"]["wikipedia"] = 10
    report_path.write_text(json.dumps(report), encoding="utf-8")
    with pytest.raises(GateFailed) as failed:
        run(SPEC, offline, out_dir=out, now=NOW.replace(hour=5), log=lambda *_: None)
    assert "±20%" in failed.value.report["checks"]["row count drift"]
    bundle, _ = run(SPEC, offline, out_dir=out, now=NOW.replace(hour=6), accept_drift=True, log=lambda *_: None)
    assert bundle.report["passed"]


def test_the_shared_fixture_matches_the_bundle_model():
    path = Path(__file__).parent / "fixtures" / "sample-bundle.json"
    bundle = Bundle.model_validate_json(path.read_text(encoding="utf-8"))
    assert len(bundle.works) == 4 and bundle.relations[0].from_ == "tvmaze_season:900021"


def test_a_show_keeps_its_season_1_work_when_a_second_season_airs(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    def fetcher_in(name: str) -> Fetcher:
        return Fetcher(cache_dir=tmp_path / name, client=httpx.Client(transport=httpx.MockTransport(handler)), sleep=lambda s: None)

    seasons = TVMAZE["_embedded"]["seasons"]
    # Before: only season 1 has aired, so the show is one work keyed by its Wikidata item.
    monkeypatch.setitem(TVMAZE["_embedded"], "seasons", [seasons[0], seasons[2]])
    before, _ = run(SPEC, fetcher_in("before"), out_dir=tmp_path / "out", now=NOW, log=lambda *_: None)
    show = next(w for w in before.works if w.key == "wikidata:Q20")
    assert show.title == "Sample"
    assert {(e.source, e.id) for e in show.external_ids} >= {("wikidata", "Q20"), ("tvmaze", "500"), ("tvmaze_season", "5001")}

    # After: season 2 airs, so the show is split. Season 1 carries the same TVmaze season ID, which is
    # what promotion matches on, so the existing work is reused instead of a second Season 1 appearing.
    monkeypatch.setitem(TVMAZE["_embedded"], "seasons", seasons)
    after, _ = run(SPEC, fetcher_in("after"), out_dir=tmp_path / "out2", now=NOW, log=lambda *_: None)
    season1 = next(w for w in after.works if w.key == "tvmaze_season:5001")
    assert ("tvmaze_season", "5001") in {(e.source, e.id) for e in season1.external_ids}


def test_an_undated_season_never_gets_the_shows_start_date(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    def build(name: str):
        f = Fetcher(cache_dir=tmp_path / name, client=httpx.Client(transport=httpx.MockTransport(handler)), sleep=lambda s: None)
        bundle, _ = run(SPEC, f, out_dir=tmp_path / f"out-{name}", now=NOW, log=lambda *_: None)
        return bundle, {w.key: w for w in bundle.works}

    # The series' own date on Wikidata, and a third season with an episode count but no premiere date.
    monkeypatch.setattr(f"{__name__}.DATES", [*DATES, {"w": uri("Q20"), "dp": lit("P580"), "date": lit("2018-04-01T00:00:00Z"), "prec": lit("11")}])
    seasons = [dict(s) for s in TVMAZE["_embedded"]["seasons"]]
    seasons[2]["episodeOrder"] = 8
    monkeypatch.setitem(TVMAZE["_embedded"], "seasons", seasons)

    # Still running (like The Witcher's season 5): announced, so it's kept without a date and comes last.
    monkeypatch.setitem(TVMAZE, "status", "Running")
    bundle, works = build("running")
    s3 = works["tvmaze_season:5003"]
    assert (s3.release_date, s3.release_date_precision, s3.total_units) == (None, None, 8)
    assert max(bundle.franchise_works, key=lambda x: x.position).work == "tvmaze_season:5003"
    assert bundle.report["checks"]["season dates"] == "ok"
    # The film follows the last season that has a date, not the announced one.
    assert [r.to for r in bundle.relations if r.from_ == "wikidata:Q30"] == ["tvmaze_season:5002"]

    # Ended, with only specials listed (like Death Note's "season 2"): it never aired.
    left_out = "tvmaze season left out (undated and no episodes listed, show ended)"
    monkeypatch.setitem(TVMAZE, "status", "Ended")
    monkeypatch.setitem(EPISODES, "5003", [{"type": "insignificant_special"}] * 2)
    bundle, works = build("ended")
    assert "tvmaze_season:5003" not in works and "tvmaze_season:5002" in works
    assert bundle.report["matchesByMethod"][left_out] == 1

    # Ended, with regular episodes listed: it aired, TVmaze just has no dates for it.
    monkeypatch.setitem(EPISODES, "5003", [{"type": "regular"}] * 8)
    bundle, works = build("ended-aired")
    s3 = works["tvmaze_season:5003"]
    assert (s3.release_date, s3.total_units) == (None, 8)
    assert ("tvmaze_season:5003", "tvmaze_season:5002") in {(r.from_, r.to) for r in bundle.relations}
    assert left_out not in bundle.report["matchesByMethod"]


def test_only_https_covers_are_kept(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    seasons = [dict(s) for s in TVMAZE["_embedded"]["seasons"]]
    seasons[0]["image"] = {"original": "http://static.tvmaze.com/s1.jpg"}
    monkeypatch.setitem(TVMAZE, "image", {"original": "javascript:alert(1)"})
    monkeypatch.setitem(TVMAZE["_embedded"], "seasons", seasons)
    f = Fetcher(cache_dir=tmp_path / "raw", client=httpx.Client(transport=httpx.MockTransport(handler)), sleep=lambda s: None)
    bundle, _ = run(SPEC, f, out_dir=tmp_path / "out", now=NOW, log=lambda *_: None)
    works = {w.key: w for w in bundle.works}
    assert works["tvmaze_season:5001"].cover_url is None
    assert works["tvmaze_season:5002"].cover_url is None
    assert bundle.report["matchesByMethod"]["cover dropped (not https)"] == 2
