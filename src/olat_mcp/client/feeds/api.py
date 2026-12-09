"""Feed calls: finding the personal RSS feed, and reading the RSS and iCal feeds."""

from __future__ import annotations

import re

from olat_mcp.client.ajax import command_html
from olat_mcp.client.base import COURSES_PATH, ClientBase
from olat_mcp.client.errors import OlatError
from olat_mcp.client.events import ComponentEvent, parse_event
from olat_mcp.client.feeds.ical import CalendarEvent, parse_ical
from olat_mcp.client.feeds.rss import FeedItem, parse_rss

_FEED_URL = re.compile(r"^https://lms\.uzh\.ch/(rss/personal|ical)/")
_RSS_URL = re.compile(r"https://lms\.uzh\.ch/rss/personal/[^\"'\s<\\]+")
_RSS_TAB = "2"  # third tab on the subscriptions page: "RSS news feed"


def check_feed_url(url: str) -> str:
    """Return ``url`` if it is an OLAT token feed, else raise ValueError."""
    if not _FEED_URL.match(url):
        msg = "not an OLAT RSS or iCal feed URL"
        raise ValueError(msg)
    return url


class FeedsApi(ClientBase):
    """The personal news and calendar feeds."""

    async def find_news_feed_url(self) -> str:
        """Look up the personal RSS feed URL on the subscriptions page."""
        _, html = await self._http.get_page(COURSES_PATH)
        home = re.search(r"/auth/HomeSite/(\d+)", html)
        if home is None:
            msg = "could not find the user's home page link"
            raise OlatError(msg)
        _, html = await self._http.get_page(f"/auth/HomeSite/{home.group(1)}/notifications/0")
        commands = await self._http.post_event(html, _rss_tab(html))
        found = _RSS_URL.search(command_html(commands))
        if found is None:
            msg = "OLAT did not show a personal RSS feed URL"
            raise OlatError(msg)
        return found.group()

    async def news(self, feed_url: str) -> list[FeedItem]:
        """Items of the personal subscription news feed."""
        return parse_rss((await self._http.get_resource(check_feed_url(feed_url))).text)

    async def calendar(self, feed_url: str) -> list[CalendarEvent]:
        """Events of an OLAT iCal feed."""
        return parse_ical((await self._http.get_resource(check_feed_url(feed_url))).text)


def _rss_tab(html: str) -> ComponentEvent:
    for match in re.finditer(r"o_XHREvent\([^)]*'taid','\d+'[^)]*\)", html):
        event = parse_event(match.group())
        if isinstance(event, ComponentEvent) and event.params.get("taid") == _RSS_TAB:
            return event
    msg = "could not find the RSS tab on the subscriptions page"
    raise OlatError(msg)
