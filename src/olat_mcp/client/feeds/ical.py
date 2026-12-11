"""Parser for OLAT's iCal calendar feed (only the fields the tools show)."""

from __future__ import annotations

import re
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class CalendarEvent:
    """One event of the iCal feed. Times are kept as iCal strings."""

    summary: str
    start: str
    end: str
    location: str
    description: str


def parse_ical(text: str) -> list[CalendarEvent]:
    """Parse the VEVENTs of an iCal feed."""
    unfolded = re.sub(r"\r?\n[ \t]", "", text)
    events: list[CalendarEvent] = []
    fields: dict[str, str] | None = None
    for line in unfolded.splitlines():
        if line == "BEGIN:VEVENT":
            fields = {}
        elif line == "END:VEVENT" and fields is not None:
            events.append(_event(fields))
            fields = None
        elif fields is not None and ":" in line:
            key, value = line.split(":", 1)
            fields[key.split(";", 1)[0]] = _unescape(value)
    return events


def _event(fields: dict[str, str]) -> CalendarEvent:
    return CalendarEvent(
        summary=fields.get("SUMMARY", ""),
        start=fields.get("DTSTART", ""),
        end=fields.get("DTEND", ""),
        location=fields.get("LOCATION", ""),
        description=fields.get("DESCRIPTION", ""),
    )


def _unescape(value: str) -> str:
    return re.sub(r"\\([nN,;\\])", lambda m: "\n" if m.group(1) in "nN" else m.group(1), value)
