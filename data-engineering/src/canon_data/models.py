"""The catalogue bundle: what the pipeline hands to backend/db for staging and promotion.

backend/db/src/catalogue.ts validates the same shape with Zod. Change both together; the shared
fixture tests/fixtures/sample-bundle.json is checked on both sides.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

MediaType = Literal["anime", "manga", "light_novel", "game", "movie", "show", "book", "comic"]
ProgressUnit = Literal["episode", "chapter", "volume", "issue", "hour", "page", "none"]
Precision = Literal["day", "month", "year"]
RelationKind = Literal["adaptation", "sequel", "prequel", "spin_off", "side_story", "remake", "alternative"]

BUNDLE_VERSION = 1


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True, alias_generator=lambda s: "".join(
        w if i == 0 else w.capitalize() for i, w in enumerate(s.split("_"))
    ))


class Provenance(Model):
    """Where a record (or some of its fields) came from."""

    source: str
    source_id: str
    licence: str
    fetched_at: str
    fields: list[str] = Field(default_factory=list)


class ExternalId(Model):
    source: str
    id: str


class AltTitle(Model):
    title: str
    language: str | None = None


class Work(Model):
    key: str  # stable across runs, e.g. "wikidata:Q24862683" or "tvmaze_season:12345"
    slug: str
    type: MediaType
    title: str
    synopsis: str | None = None
    release_date: str | None = None  # YYYY-MM-DD; month/year precision saved as the first day
    release_date_precision: Precision | None = None
    progress_unit: ProgressUnit
    total_units: int | None = None
    cover_url: str | None = None
    alt_titles: list[AltTitle] = Field(default_factory=list)
    external_ids: list[ExternalId] = Field(default_factory=list)
    provenance: list[Provenance] = Field(default_factory=list)


class Franchise(Model):
    key: str
    slug: str
    name: str
    description: str | None = None
    provenance: list[Provenance] = Field(default_factory=list)


class FranchiseWork(Model):
    franchise: str  # Franchise.key
    work: str  # Work.key
    position: int


class Relation(Model):
    """`from_` is a `kind` of `to`: e.g. Season 2 is a sequel of Season 1, the anime an adaptation of the manga."""

    from_: str = Field(alias="from")
    to: str
    kind: RelationKind
    source: str


class Reject(Model):
    source: str
    source_id: str
    reason: str


class SourceInfo(Model):
    source: str
    licence: str
    url: str
    attribution: str | None = None


class Bundle(Model):
    version: int = BUNDLE_VERSION
    run_id: str
    generated_at: str
    sources: list[SourceInfo]
    franchises: list[Franchise]
    works: list[Work]
    franchise_works: list[FranchiseWork]
    relations: list[Relation]
    rejects: list[Reject] = Field(default_factory=list)
    report: dict = Field(default_factory=dict)
