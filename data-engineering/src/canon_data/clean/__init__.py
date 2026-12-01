"""Validate and normalise raw records.

- Titles: Unicode NFKC, trimmed; native script kept as an alternate title with its language code.
- Dates: ISO 8601 plus a precision flag (day, month or year).
- Units: map to Canon progress units (episode, chapter, volume, issue, hour, page).
- Media type: map to Canon's 8 media types; unknown types are rejected, never guessed.
"""

from .media import EXCLUDED_CLASSES, MEDIA_CLASSES, classify, progress_unit
from .text import clean_title, slugify, strip_html, synopsis
from .dates import plausible, to_date

__all__ = [
    "EXCLUDED_CLASSES",
    "MEDIA_CLASSES",
    "classify",
    "progress_unit",
    "clean_title",
    "slugify",
    "strip_html",
    "synopsis",
    "plausible",
    "to_date",
]
