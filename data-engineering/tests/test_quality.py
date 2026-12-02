from canon_data.models import ExternalId, Franchise, FranchiseWork, Provenance, Relation, Work
from canon_data.quality import run_gate


def work(key: str, **kw) -> Work:
    base = dict(
        key=key,
        slug=key.replace(":", "-").lower(),
        type="book",
        title=key,
        progress_unit="page",
        external_ids=[ExternalId(source="wikidata", id=key)],
        provenance=[Provenance(source="wikidata", source_id=key, licence="CC0-1.0", fetched_at="2026-01-01T00:00:00+00:00")],
    )
    return Work(**{**base, **kw})


FR = [Franchise(key="franchise:f", slug="f", name="F")]


def links(*keys: str) -> list[FranchiseWork]:
    return [FranchiseWork(franchise="franchise:f", work=k, position=i) for i, k in enumerate(keys)]


def test_a_clean_run_passes():
    works = [work("A"), work("B")]
    gate = run_gate(works, FR, links("A", "B"), [Relation(from_="B", to="A", kind="sequel", source="wikidata")])
    assert gate.passed, gate.checks
    assert len(gate.works) == 2


def test_bad_rows_are_rejected_without_stopping_the_run():
    works = [work("A"), work("B", total_units=0), work("C", release_date="1700-01-01", release_date_precision="year")]
    gate = run_gate(works, FR, links("A", "B", "C"), [])
    assert gate.passed
    assert [w.key for w in gate.works] == ["A"]
    assert {r.source_id for r in gate.rejects} == {"B", "C"}


def test_an_external_id_on_two_works_stops_the_run():
    works = [work("A"), work("B", external_ids=[ExternalId(source="wikidata", id="A")])]
    gate = run_gate(works, FR, links("A", "B"), [])
    assert not gate.passed
    assert "unique IDs" in gate.checks and gate.checks["unique IDs"] != "ok"


def test_a_sequel_loop_stops_the_run():
    rels = [Relation(from_="A", to="B", kind="sequel", source="wikidata"), Relation(from_="B", to="A", kind="sequel", source="wikidata")]
    gate = run_gate([work("A"), work("B")], FR, links("A", "B"), rels)
    assert not gate.passed
    assert "loop" in gate.checks["clean graph"]


def test_an_empty_franchise_stops_the_run():
    gate = run_gate([work("A")], FR + [Franchise(key="franchise:g", slug="g", name="G")], links("A"), [])
    assert not gate.passed
    assert "g" in gate.checks["franchises"]


def test_row_count_drift_needs_a_person_to_accept_it():
    works = [work("A")]
    gate = run_gate(works, FR, links("A"), [], previous_counts={"wikidata": 10})
    assert not gate.passed
    assert "±20%" in gate.checks["row count drift"]
    accepted = run_gate(works, FR, links("A"), [], previous_counts={"wikidata": 10}, accept_drift=True)
    assert accepted.passed
    assert accepted.checks["row count drift"].startswith("accepted")


def test_a_season_dated_before_the_one_it_follows_is_reported():
    works = [work("S1", release_date="2019-12-20"), work("S2", release_date="2019-12-20"), work("S3")]
    rels = [Relation(from_="S2", to="S1", kind="sequel", source="tvmaze"), Relation(from_="S3", to="S2", kind="sequel", source="tvmaze")]
    gate = run_gate(works, FR, links("S1", "S2", "S3"), rels)
    assert gate.passed
    assert "S2" in gate.checks["season dates"] and "S3" not in gate.checks["season dates"]


def test_a_dated_season_after_an_undated_one_is_reported():
    works = [work("S1", release_date="2019-12-20"), work("S2"), work("S3", release_date="2021-04-01"), work("S4"), work("S5")]
    rels = [Relation(from_=f"S{n + 1}", to=f"S{n}", kind="sequel", source="tvmaze") for n in range(1, 5)]
    gate = run_gate(works, FR, links("S1", "S2", "S3", "S4", "S5"), rels)
    assert gate.passed
    assert gate.checks["season dates"].endswith("['S3']")
