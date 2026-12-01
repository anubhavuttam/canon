import importlib

STAGES = ["extract", "clean", "match", "franchise", "quality", "load"]
SOURCES = ["wikidata", "tvmaze", "tmdb", "igdb", "openlibrary", "gcd"]


def test_pipeline_stages_import():
    for stage in STAGES:
        importlib.import_module(f"canon_data.{stage}")


def test_every_source_has_a_module():
    for source in SOURCES:
        module = importlib.import_module(f"canon_data.sources.{source}")
        assert module.__doc__, f"{source} must document its licence and limits"
