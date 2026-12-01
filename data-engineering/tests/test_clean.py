from datetime import date

from canon_data.clean import classify, plausible, progress_unit, slugify, synopsis, to_date


def test_classify_picks_the_most_specific_type():
    # "anime film" is also a "film": it counts as anime, tracked in one sitting.
    assert classify(["Q20650540", "Q11424"]) == ("anime", None)
    assert progress_unit("anime", ["Q20650540", "Q11424"]) == "none"
    assert classify(["Q63952888"]) == ("anime", None)
    assert progress_unit("anime", ["Q63952888"]) == "episode"
    assert classify(["Q7889"]) == ("game", None)
    assert classify(["Q747381", "Q2421000"]) == ("light_novel", None)


def test_classify_skips_episodes_and_containers_and_rejects_unknown_types():
    assert classify(["Q21191270"])[1] == "excluded: television series episode"
    assert classify(["Q7889", "Q61475894"])[1] == "excluded: cancelled or unreleased video game"
    media, reason = classify(["Q131436"])
    assert media is None and reason == "unknown media type: Q131436"
    assert classify([]) == (None, "unknown media type: no instance-of")


def test_dates_keep_their_precision():
    assert to_date("2016-02-15") == ("2016-02-15", "day")
    assert to_date("2016-02-15", "month") == ("2016-02-01", "month")
    assert to_date("1965-08-01", "year") == ("1965-01-01", "year")
    assert to_date("2019") == ("2019-01-01", "year")
    assert to_date("2019-07") == ("2019-07-01", "month")
    assert to_date("not a date") == (None, None)
    assert to_date(None) == (None, None)


def test_plausible_dates():
    today = date(2026, 12, 1)
    assert plausible("1800-01-01", today) and plausible("2029-06-01", today)
    assert not plausible("1799-12-31", today)
    assert not plausible("2030-01-01", today)
    assert plausible(None, today)


def test_synopsis_keeps_whole_sentences_and_initials():
    text = "<p>Sample is a manga by J. K. Author in the U.S. market. It follows a test. It has chapters. A fourth sentence.</p>"
    assert synopsis(text) == "Sample is a manga by J. K. Author in the U.S. market. It follows a test. It has chapters."
    long = "Word " * 200
    out = synopsis(long, max_chars=50)
    assert out.endswith("…") and len(out) <= 51
    assert synopsis("") is None and synopsis(None) is None


def test_slugify():
    assert slugify("Frieren: Beyond Journey's End") == "frieren-beyond-journey-s-end"
    assert slugify("Spy × Family") == "spy-family"
    assert slugify("Pokémon & Friends") == "pokemon-and-friends"
    assert slugify("デューン") == "work"
