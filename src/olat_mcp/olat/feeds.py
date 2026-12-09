"""OLAT's personal token feeds: subscription news (RSS) and calendar (iCal).

Both are plain URLs with a secret token in the path and work without a session, so they
keep answering after the session expires. The URLs are secrets: store them like one.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from email.utils import parsedate_to_datetime
from typing import TYPE_CHECKING
from xml.etree import ElementTree as ET

from selectolax.lexbor import LexborHTMLParser

if TYPE_CHECKING:
    from datetime import datetime

_FEED_PATH = re.compile(r"^https://lms\.uzh\.ch/(rss/personal|ical)/")


def check_feed_url(url: str) -> str:
    """Return ``url`` if it is an OLAT token feed, else raise ValueError."""
    if not _FEED_PATH.match(url):
        msg = "not an OLAT RSS or iCal feed URL"
        raise ValueError(msg)
    return url


@dataclass(frozen=True)
class FeedItem:
    """One entry of the subscription news feed."""

    title: str
    link: str
    published: datetime | None
    text: str


def parse_rss(xml: str) -> list[FeedItem]:
    """Parse the personal RSS feed."""
    items: list[FeedItem] = []
    for item in ET.fromstring(xml).iter("item"):  # noqa: S314 - the feed comes from OLAT over TLS
        description = item.findtext("description") or ""
        date = item.findtext("pubDate")
        items.append(
            FeedItem(
                title=(item.findtext("title") or "").strip(),
                link=(item.findtext("link") or "").strip(),
                published=parsedate_to_datetime(date) if date else None,
                text=LexborHTMLParser(description).text(separator=" ", strip=True),
            )
        )
    return items


@dataclass(frozen=True)
class CalendarEvent:
    """One event of the iCal feed. Times are kept as iCal strings."""

    summary: str
    start: str
    end: str
    location: str
    description: str


def parse_ical(text: str) -> list[CalendarEvent]:
    """Parse the VEVENTs of an iCal feed (only the fields the tools show)."""
    unfolded = re.sub(r"\r?\n[ \t]", "", text)
    events: list[CalendarEvent] = []
    fields: dict[str, str] | None = None
    for line in unfolded.splitlines():
        if line == "BEGIN:VEVENT":
            fields = {}
        elif line == "END:VEVENT" and fields is not None:
            events.append(
                CalendarEvent(
                    summary=fields.get("SUMMARY", ""),
                    start=fields.get("DTSTART", ""),
                    end=fields.get("DTEND", ""),
                    location=fields.get("LOCATION", ""),
                    description=fields.get("DESCRIPTION", ""),
                )
            )
            fields = None
        elif fields is not None and ":" in line:
            key, value = line.split(":", 1)
            fields[key.split(";", 1)[0]] = _unescape(value)
    return events


def _unescape(value: str) -> str:
    return re.sub(r"\\([nN,;\\])", lambda m: "\n" if m.group(1) in "nN" else m.group(1), value)
