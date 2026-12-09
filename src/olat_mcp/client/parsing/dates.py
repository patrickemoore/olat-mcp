"""Dates as OLAT prints them, in Zurich time, turned into aware datetimes."""

from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone

CET, CEST = timezone(timedelta(hours=1)), timezone(timedelta(hours=2))
# English UI: 12/9/2026, 2:00 PM. German UI: 09.12.2026 14:00.
_US = re.compile(r"(\d{1,2})/(\d{1,2})/(\d{4}),?\s+(\d{1,2}):(\d{2})\s*([AP]M)?", re.IGNORECASE)
_EU = re.compile(r"(\d{1,2})\.(\d{1,2})\.(\d{4}),?\s+(\d{1,2}):(\d{2})")


def parse_date(value: str) -> datetime | None:
    """The first date and time in ``value`` as Zurich time, or None if there is none."""
    if us := _US.search(value):
        month, day, year, hour, minute = (int(g) for g in us.groups()[:5])
        if us.group(6):
            hour = hour % 12 + (12 if us.group(6).upper() == "PM" else 0)
    elif eu := _EU.search(value):
        day, month, year, hour, minute = (int(g) for g in eu.groups())
    else:
        return None
    local = datetime(year, month, day, hour, minute)  # noqa: DTZ001 - zone added below
    return local.replace(tzinfo=zurich_zone(local))


def zurich_zone(local: datetime) -> timezone:
    """CET or CEST for a Zurich wall-clock time (EU rule: last Sundays of March, October)."""
    start = _last_sunday(local.year, 3).replace(hour=2)
    end = _last_sunday(local.year, 10).replace(hour=3)
    return CEST if start <= local.replace(tzinfo=None) < end else CET


def _last_sunday(year: int, month: int) -> datetime:
    last = datetime(year, month, 31)  # noqa: DTZ001 - wall-clock date only
    return last - timedelta(days=(last.weekday() + 1) % 7)
