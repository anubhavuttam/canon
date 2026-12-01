"""Validate and normalise raw records.

- Parse each record into a Pydantic model per source; failures go to `rejects` with a reason.
- Titles: Unicode NFKC, trimmed; native script kept as an alternate title with its language code.
- Dates: ISO 8601 plus a precision flag (day, month or year).
- Units: map to Canon progress units (episode, chapter, volume, issue, hour, page).
- Media type: map to Canon's 8 media types; unknown types are rejected, never guessed.
"""
