"""Titles, slugs and synopses."""

from __future__ import annotations

import html
import re
import unicodedata

_TAGS = re.compile(r"<[^>]+>")
_SPACE = re.compile(r"\s+")
# A sentence ends at . ! or ? followed by a space and a capital letter or quote; initials like
# "J. K." and abbreviations like "U.S." are kept together.
_SENTENCE_END = re.compile(r"(?<!\b[A-Z])(?<!\b(?:Mr|Ms|Dr|St|Jr|Sr|vs|No))([.!?])\s+(?=[A-Z\"“‘'(])")


def clean_title(value: str) -> str:
    return _SPACE.sub(" ", unicodedata.normalize("NFKC", value)).strip()


def strip_html(value: str | None) -> str | None:
    if not value:
        return None
    text = _SPACE.sub(" ", html.unescape(_TAGS.sub(" ", value))).strip()
    return text or None


def synopsis(value: str | None, max_chars: int = 420, max_sentences: int = 3) -> str | None:
    """The opening sentences of a description, cut at a sentence end, never mid-word."""
    text = strip_html(value)
    if not text:
        return None
    text = unicodedata.normalize("NFKC", text)
    parts = _SENTENCE_END.split(text)
    # split() keeps the punctuation as separate items: rejoin sentence + its end mark.
    sentences = ["".join(parts[i : i + 2]).strip() for i in range(0, len(parts), 2)]
    out = ""
    for sentence in sentences[:max_sentences]:
        candidate = f"{out} {sentence}".strip()
        if len(candidate) > max_chars and out:
            break
        out = candidate
    if len(out) > max_chars:
        out = out[: max_chars].rsplit(" ", 1)[0].rstrip(",;:") + "…"
    return out


def slugify(value: str) -> str:
    """Lowercase ASCII words joined by hyphens; titles with no Latin letters fall back to 'work'."""
    ascii_text = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_text.lower().replace("&", " and ")).strip("-")
    return slug[:80].rstrip("-") or "work"
