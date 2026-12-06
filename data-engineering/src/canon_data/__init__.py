"""Canon data engineering pipeline.

Stages run in order: extract -> validate/clean -> match -> franchise -> quality -> load.
Nothing reaches the product tables unless every quality check passes.
See docs/canon-v1-spec.html, sections 6 and 11.5.
"""
