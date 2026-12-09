"""Low-level HTTP access to the OLAT web UI.

Rules this module enforces for every request:

* GET only business paths (``/auth/RepositoryEntry/...``), mapper resources (``/m/...``)
  and token feeds. Component URLs (``/auth/1%3A2%3A...``) trigger UI actions, logout
  among them, so a GET to one is refused.
* POST only events on the read-only allow-list (see :mod:`olat_mcp.olat.events`).
* One request at a time per session, at least ``min_interval`` seconds apart.
"""

from __future__ import annotations

import asyncio
import json
import re
import time
from contextlib import asynccontextmanager
from typing import TYPE_CHECKING, Any, Self
from urllib.parse import urljoin, urlsplit

import httpx
from selectolax.lexbor import LexborHTMLParser

from olat_mcp.olat.errors import OlatError, ReadOnlyViolationError, SessionExpiredError
from olat_mcp.olat.events import ComponentEvent, FormEvent, assert_read_only
from olat_mcp.olat.session import Cookie, SessionState

if TYPE_CHECKING:
    from collections.abc import AsyncIterator

BASE_URL = "https://lms.uzh.ch"
USER_AGENT = "olat-mcp/0.1 (read-only; +https://github.com/patrickemoore/olat-mcp)"
_SAFE_PATH = re.compile(r"^/(auth/[A-Za-z]|m/|raw/|rss/|ical/)")
_RELOAD = re.compile(r'window\.location\.replace\("([^"]*)"\s*\+\s*window\.name\)')
_CSRF = re.compile(r"'_csrf','([^']+)'")
_MAX_HOPS = 8
_HTTP_REDIRECT = range(300, 400)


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


def command_html(commands: dict[str, Any]) -> str:
    """Join the HTML fragments of all redraw commands in an AJAX response."""
    return "\n".join(
        part.get("hfrag") or ""
        for cmd in commands.get("cmds", [])
        if cmd.get("cmd") == 2  # noqa: PLR2004 - OLAT's "redraw components" command
        for part in cmd.get("cda", {}).get("cps", [])
    )


def command_redirect(commands: dict[str, Any]) -> str | None:
    """Return the redirect target of an AJAX response (used for downloads), if any."""
    for cmd in commands.get("cmds", []):
        if cmd.get("cmd") == 5 and cmd.get("cda", {}).get("rurl"):  # noqa: PLR2004 - redirect
            return str(cmd["cda"]["rurl"])
    return None


class OlatHttp:
    """A rate-limited, read-only HTTP session against lms.uzh.ch."""

    def __init__(
        self,
        state: SessionState,
        *,
        min_interval: float = 0.5,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        """Wrap ``state``; ``transport`` is for tests."""
        self._state = state
        self._min_interval = min_interval
        self._lock = asyncio.Lock()
        self._last = 0.0
        cookies = httpx.Cookies()
        for c in state.cookies:
            cookies.set(c.name, c.value, domain=c.domain, path=c.path)
        self._client = httpx.AsyncClient(
            base_url=BASE_URL,
            cookies=cookies,
            headers={"User-Agent": USER_AGENT, "Accept-Language": "en"},
            timeout=httpx.Timeout(30.0, read=120.0),
            transport=transport,
        )

    async def __aenter__(self) -> Self:
        """Use as an async context manager."""
        return self

    async def __aexit__(self, *_: object) -> None:
        """Close the connection pool."""
        await self.aclose()

    async def aclose(self) -> None:
        """Close the connection pool."""
        await self._client.aclose()

    @property
    def state(self) -> SessionState:
        """The session including any cookies OLAT has refreshed since it was loaded."""
        self._state.cookies = [
            Cookie(c.name, c.value or "", c.domain, c.path) for c in self._client.cookies.jar
        ]
        return self._state

    async def _pace(self) -> None:
        wait = self._last + self._min_interval - time.monotonic()
        if wait > 0:
            await asyncio.sleep(wait)
        self._last = time.monotonic()

    async def get_page(self, path: str) -> tuple[str, str]:
        """GET a business path and return ``(final_path, html)``.

        Follows redirects and OLAT's ``window.name`` reload page, and raises
        :class:`SessionExpiredError` when OLAT answers with its signed-out start page.
        """
        url = path
        async with self._lock:
            for _ in range(_MAX_HOPS):
                url = check_safe_get(url)
                if "oow=" not in url:
                    url += ("&" if "?" in url else "?") + f"oow={self._state.window_id}"
                await self._pace()
                response = await self._client.get(url)
                if response.status_code in _HTTP_REDIRECT and "location" in response.headers:
                    url = response.headers["location"]
                    continue
                if response.status_code >= httpx.codes.BAD_REQUEST:
                    msg = f"OLAT answered HTTP {response.status_code} for {path}"
                    raise OlatError(msg)
                html = response.text
                if reload := _RELOAD.search(html[:4000]):
                    url = reload.group(1) + self._state.window_id
                    continue
                if is_signed_out(html):
                    msg = "the OLAT session has expired; sign in again"
                    raise SessionExpiredError(msg)
                return url, html
        msg = f"too many redirects for {path}"
        raise OlatError(msg)

    async def get_resource(self, path: str) -> httpx.Response:
        """GET a mapper resource or token feed and return the full response."""
        async with self._lock:
            await self._pace()
            response = await self._client.get(check_safe_get(path))
        response.raise_for_status()
        return response

    async def post_event(self, page_html: str, event: FormEvent | ComponentEvent) -> dict[str, Any]:
        """Fire an allow-listed UI event from ``page_html`` and return OLAT's AJAX commands."""
        assert_read_only(event)
        if isinstance(event, ComponentEvent):
            action = event.url
            csrf_match = _CSRF.search(page_html)
            data = {**event.params, "_csrf": csrf_match.group(1) if csrf_match else ""}
        else:
            form = LexborHTMLParser(page_html).css_first(f"form#{event.form_id}")
            if form is None:
                msg = f"form {event.form_id} not found on the page"
                raise OlatError(msg)
            action = form.attributes.get("action") or ""
            csrf = form.css_first("input[name=_csrf]")
            data = {
                "_csrf": (csrf.attributes.get("value") or "") if csrf else "",
                "dispatchuri": event.dispatch_uri,
                "dispatchevent": event.dispatch_event,
                **event.params,
            }
        if not action.startswith("/auth/"):
            msg = f"unexpected event target {action!r}"
            raise ReadOnlyViolationError(msg)
        async with self._lock:
            await self._pace()
            response = await self._client.post(
                action, data=data, headers={"X-Requested-With": "XMLHttpRequest"}
            )
        try:
            commands: dict[str, Any] = json.loads(response.text)
        except json.JSONDecodeError as exc:
            if is_signed_out(response.text):
                msg = "the OLAT session has expired; sign in again"
                raise SessionExpiredError(msg) from exc
            msg = "OLAT did not answer the event with AJAX commands"
            raise OlatError(msg) from exc
        return commands

    @asynccontextmanager
    async def stream(self, path: str) -> AsyncIterator[httpx.Response]:
        """Stream a mapper resource (a file download)."""
        async with self._lock:
            await self._pace()
            async with self._client.stream("GET", check_safe_get(path)) as response:
                response.raise_for_status()
                yield response
