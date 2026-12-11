"""Parser for the personal subscription news feed (RSS)."""

from __future__ import annotations

from dataclasses import dataclass
from email.utils import parsedate_to_datetime
from typing import TYPE_CHECKING
from xml.etree import ElementTree as ET

from selectolax.lexbor import LexborHTMLParser

if TYPE_CHECKING:
    from datetime import datetime


@dataclass(frozen=True, slots=True)
class FeedItem:
    """One entry of the subscription news feed."""

    title: str
    link: str
    published: datetime | None
    text: str


def parse_rss(xml: str) -> list[FeedItem]:
    """Parse the personal RSS feed."""
    return [_item(item) for item in ET.fromstring(xml).iter("item")]  # noqa: S314 - OLAT over TLS


def _item(item: ET.Element) -> FeedItem:
    date = item.findtext("pubDate")
    return FeedItem(
        title=(item.findtext("title") or "").strip(),
        link=(item.findtext("link") or "").strip(),
        published=parsedate_to_datetime(date) if date else None,
        text=LexborHTMLParser(item.findtext("description") or "").text(separator=" ", strip=True),
    )
