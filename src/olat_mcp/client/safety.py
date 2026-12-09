"""What the client may send to OLAT, and how to read OLAT's AJAX answers.

* GET only business paths (``/auth/RepositoryEntry/...``), mapper resources (``/m/...``)
  and token feeds. Component URLs (``/auth/1%3A2%3A...``) trigger UI actions, logout
  among them, so a GET to one is refused.
* POST only events on the read-only allow-list (see :mod:`olat_mcp.client.ajax`).
"""

from __future__ import annotations

import re
from typing import TYPE_CHECKING
from urllib.parse import urljoin, urlsplit

from selectolax.lexbor import LexborHTMLParser

from olat_mcp.client.errors import OlatError, ReadOnlyViolationError, SessionExpiredError

if TYPE_CHECKING:
    import httpx

BASE_URL = "https://lms.uzh.ch"
_SAFE_PATH = re.compile(r"^/(auth/[A-Za-z]|m/|raw/|rss/|ical/)")
_RELOAD = re.compile(r'window\.location\.replace\("([^"]*)"\s*\+\s*window\.name\)')


def check_safe_get(url: str) -> str:
    """Return the path of ``url`` if a GET to it cannot change anything, else raise."""
    parts = urlsplit(urljoin(BASE_URL, url))
    if f"{parts.scheme}://{parts.netloc}" != BASE_URL:
        msg = f"refusing to leave {BASE_URL}: {parts.netloc}"
        raise ReadOnlyViolationError(msg)
    if not _SAFE_PATH.match(parts.path):
        msg = f"refusing GET of non-business path {parts.path}"
        raise ReadOnlyViolationError(msg)
    return parts.path + (f"?{parts.query}" if parts.query else "")


def is_signed_out(html: str) -> bool:
    """Whether a page is OLAT's public start page, which it serves once a session is gone."""
    body = LexborHTMLParser(html).css_first("body")
    return body is not None and "o_dmz" in (body.attributes.get("class") or "").split()


def reload_target(html: str) -> str | None:
    """The URL of OLAT's ``window.name`` reload page (without the window id), if it is one."""
    match = _RELOAD.search(html[:4000])
    return match.group(1) if match else None


def page_html(response: httpx.Response) -> str:
    """The HTML of a page response, or an error if OLAT refused or the session is gone."""
    if response.is_error:
        msg = f"OLAT answered HTTP {response.status_code} for {response.url.path}"
        raise OlatError(msg)
    check_signed_in(response.text)
    return response.text


def check_signed_in(html: str) -> None:
    """Raise :class:`SessionExpiredError` if ``html`` is OLAT's signed-out start page."""
    if is_signed_out(html):
        msg = "the OLAT session has expired; sign in again"
        raise SessionExpiredError(msg)
