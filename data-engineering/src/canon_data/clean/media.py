"""Wikidata classes (P31 "instance of") → Canon media types.

Only the classes listed here are accepted. Anything else is rejected with its class in the reason,
so the list grows by deliberate additions, never by guessing.
"""

from __future__ import annotations

# Canon type, and whether a TV-style work is split into TVmaze seasons.
MEDIA_CLASSES: dict[str, str] = {
    # Films
    "Q11424": "movie",  # film
    "Q24869": "movie",  # feature film
    "Q506240": "movie",  # television film
    "Q202866": "movie",  # animated film
    "Q1257444": "movie",  # film adaptation
    # Anime (series and films)
    "Q63952888": "anime",  # anime television series
    "Q20650540": "anime",  # anime film
    "Q1107": "anime",  # anime
    "Q104775758": "anime",  # anime television special
    "Q1047299": "anime",  # original net animation (ONA)
    "Q113687694": "anime",  # original video animation (OVA) series
    # TV
    "Q5398426": "show",  # television series
    "Q117467246": "show",  # animated television series
    "Q581714": "show",  # animated series
    "Q1259759": "show",  # miniseries
    "Q526877": "show",  # web series
    "Q117467240": "show",  # animated web series
    # Games
    "Q7889": "game",  # video game
    "Q4393107": "game",  # video game remake
    "Q1066707": "game",  # downloadable content
    "Q209163": "game",  # expansion pack
    # Books
    "Q7725634": "book",  # literary work
    "Q8261": "book",  # novel
    "Q571": "book",  # book
    "Q47461344": "book",  # written work
    "Q2421000": "book",  # novelization
    "Q1279564": "book",  # short story collection
    # Manga and light novels
    "Q21198342": "manga",  # manga series
    "Q8274": "manga",  # manga
    "Q747381": "light_novel",  # light novel
    "Q104213567": "light_novel",  # light novel series
    # Comics
    "Q14406742": "comic",  # comic book series
    "Q1760610": "comic",  # comic book
    "Q725377": "comic",  # graphic novel
    "Q1004": "comic",  # comics
    "Q838795": "comic",  # comic strip
}

# Not works Canon tracks: episodes and seasons (TV is split into seasons from TVmaze instead), series
# and franchise containers, and things that were never released. Skipped without a reject.
EXCLUDED_CLASSES: dict[str, str] = {
    "Q21191270": "television series episode",
    "Q102364578": "anime television series episode",
    "Q116048824": "animated series episode",
    "Q21664088": "two-part episode",
    "Q50914552": "four-part episode",
    "Q2290276": "season finale",
    "Q29197": "season premiere",
    "Q3252662": "series finale",
    "Q111660893": "series premiere",
    "Q103842826": "beach episode",
    "Q3464665": "television series season",
    "Q100269041": "anime television series season",
    "Q13593966": "literary trilogy",
    "Q1667921": "novel series",
    "Q277759": "book series",
    "Q7058673": "video game series",
    "Q24856": "film series",
    "Q7725310": "series of creative works",
    "Q53843792": "literary dylogy",
    "Q2621812": "dilogy",
    "Q196600": "media franchise",
    "Q27888335": "short story series",
    "Q13406463": "Wikimedia list article",
    "Q18011171": "unfinished or abandoned film project",
    "Q18011172": "film project",
    "Q61475894": "cancelled or unreleased video game",
    "Q73548809": "non-existent video game",
    "Q64170203": "video game project",
    "Q140723179": "unaired animated television pilot",
    "Q1980247": "chapter",
    "Q28869365": "issue",
}

# When an item has classes of several types (e.g. "anime film" and "film"), the first wins.
PRIORITY = ["anime", "light_novel", "manga", "comic", "game", "show", "movie", "book"]

UNITS = {
    "movie": "none",
    "show": "episode",
    "anime": "episode",
    "game": "hour",
    "book": "page",
    "manga": "chapter",
    "light_novel": "volume",
    "comic": "issue",
}


def classify(classes: list[str]) -> tuple[str | None, str | None]:
    """(media type, None) for a work; (None, reason) when it's excluded or unknown.

    An excluded reason starts with "excluded:"; an unknown one with "unknown media type:".
    """
    excluded = [EXCLUDED_CLASSES[c] for c in classes if c in EXCLUDED_CLASSES]
    if excluded:
        return None, f"excluded: {excluded[0]}"
    types = {MEDIA_CLASSES[c] for c in classes if c in MEDIA_CLASSES}
    if not types:
        return None, "unknown media type: " + ", ".join(classes or ["no instance-of"])
    return next(t for t in PRIORITY if t in types), None


def is_film(classes: list[str]) -> bool:
    """Anime films are typed "anime" but tracked as one sitting, like films."""
    return any(MEDIA_CLASSES.get(c) == "movie" or c == "Q20650540" for c in classes)


def progress_unit(media_type: str, classes: list[str]) -> str:
    if media_type == "anime" and is_film(classes):
        return "none"
    return UNITS[media_type]
