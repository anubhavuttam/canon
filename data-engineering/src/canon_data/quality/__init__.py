"""Quality gate: checks that must pass before anything is loaded.

Required fields, unique external IDs, valid units, plausible dates, no relation loops,
non-empty franchises, row-count drift within the agreed threshold. Any failure stops the run.
"""
