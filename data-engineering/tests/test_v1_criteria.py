"""v1 acceptance criteria with no pipeline code yet (spec section 7), written first as failing tests.

Each test is marked xfail(strict=True): it passes while the feature is missing, and fails as soon as
the feature works, so whoever builds it has to remove the mark. Names follow the spec's proposals
(section 11.5). The builder may rename them but must keep the behaviour each test checks.

Criterion 8: a standalone seed list (data-engineering/standalone.toml), ranked by Wikidata sitelinks.
Criterion 13: chronological drafts from Wikidata series positions (P1545), carried in the bundle.
"""

import json
from pathlib import Path

import pytest

from canon_data.models import Bundle

FIXTURE = Path(__file__).parent / "fixtures" / "sample-bundle.json"

# Spec section 6: target counts per medium. Shows and anime split into seasons, so works rows will be more.
TARGETS = {"movie": 2000, "show": 1000, "game": 1000, "book": 1000, "anime": 500, "manga": 500}

not_built = pytest.mark.xfail(strict=True, reason="v1 feature not built yet: remove this mark when it is")


@not_built
def test_standalone_seed_list_covers_every_medium_with_the_target_counts():
    from canon_data.config import load_standalone

    specs = load_standalone()
    by_medium = {s.medium: s for s in specs}
    assert set(TARGETS) <= set(by_medium)
    for medium, count in TARGETS.items():
        spec = by_medium[medium]
        assert spec.count == count, medium
        assert spec.wikidata_classes, f"{medium} needs at least one Wikidata class"
    assert sum(s.count for s in specs) >= 6000


@not_built
def test_standalone_works_get_no_franchise_link():
    from canon_data.pipeline import standalone_bundle_part

    # One standalone film, as the extract stage would hand it over.
    part = standalone_bundle_part(
        [{"key": "wikidata:Q155653", "slug": "spirited-away", "type": "movie", "title": "Spirited Away", "progressUnit": "none"}]
    )
    assert [w.key for w in part.works] == ["wikidata:Q155653"]
    assert part.franchise_works == []


@not_built
def test_chronological_draft_orders_works_by_series_position():
    from canon_data.franchise import chronological_draft

    # P1545 values are strings; "10" sorts after "2", and works without a position are left out.
    positions = {"wikidata:Q1": "2", "wikidata:Q2": "10", "wikidata:Q3": "1", "wikidata:Q4": None}
    assert chronological_draft(positions) == ["wikidata:Q3", "wikidata:Q1", "wikidata:Q2"]


@not_built
def test_bundle_carries_chronological_drafts_for_promotion():
    # backend/db/src/catalogue.test.ts sends the same field (criterion 13 there).
    raw = json.loads(FIXTURE.read_text(encoding="utf-8"))
    raw["chronologicalDrafts"] = [
        {"franchise": "franchise:sample-saga", "source": "wikidata:P1545", "steps": ["wikidata:Q900010", "wikidata:Q900030"]}
    ]
    bundle = Bundle.model_validate(raw)
    assert bundle.model_dump(by_alias=True)["chronologicalDrafts"][0]["steps"] == ["wikidata:Q900010", "wikidata:Q900030"]
