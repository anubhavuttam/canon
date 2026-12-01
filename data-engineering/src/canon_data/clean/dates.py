"""Release dates with a precision flag."""

from __future__ import annotations

from datetime import date


def to_date(value: str | None, precision: str | None = "day") -> tuple[str | None, str | None]:
    """Normalise to (YYYY-MM-DD, precision). Month and year precision are saved as the first day."""
    if not value:
        return None, None
    value = value.strip()[:10]
    try:
        if len(value) == 4:
            return f"{int(value):04d}-01-01", "year"
        if len(value) == 7:
            y, m = value.split("-")
            return date(int(y), int(m), 1).isoformat(), "month"
        y, m, d = (int(p) for p in value.split("-"))
    except ValueError:
        return None, None
    if precision == "year":
        return f"{y:04d}-01-01", "year"
    if precision == "month":
        return date(y, max(m, 1), 1).isoformat(), "month"
    try:
        return date(y, m, d).isoformat(), "day"
    except ValueError:
        return None, None


def plausible(value: str | None, today: date | None = None) -> bool:
    """Between 1800 and three years from now (the quality gate's date rule)."""
    if value is None:
        return True
    today = today or date.today()
    year = int(value[:4])
    return 1800 <= year <= today.year + 3
