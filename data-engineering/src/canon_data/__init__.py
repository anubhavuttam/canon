"""Canon data engineering pipeline.

Stages run in order: extract -> validate/clean -> match -> franchise -> quality -> load.
Nothing reaches the product tables unless every quality check passes.
See docs/phase-1-technical-plan.md, section "Data engineering pipeline".
"""
