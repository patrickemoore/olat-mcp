"""Rate-limited, read-only HTTP session against lms.uzh.ch (one request at a time)."""

from __future__ import annotations

import asyncio
import json
import time
from contextlib import asynccontextmanager
from typing import TYPE_CHECKING, Any

import httpx

from olat_mcp.client import safety
from olat_mcp.client.ajax import event_request
from olat_mcp.client.errors import OlatError

if TYPE_CHECKING:
    from collections.abc import AsyncIterator

    from olat_mcp.client.events import ComponentEvent, FormEvent
    from olat_mcp.client.session import SessionState

USER_AGENT = "olat-mcp/0.1 (read-only; +https://github.com/patrickemoore/olat-mcp)"
_MAX_HOPS = 8


class OlatHttp:
    """HTTP access for one session."""

    def __init__(self, state: SessionState, *, min_interval: float = 0.5) -> None:
        """Wrap ``state``."""
        self._state, self._min_interval = state, min_interval
        self._lock, self._last = asyncio.Lock(), 0.0
        self._client = httpx.AsyncClient(
            base_url=safety.BASE_URL, cookies=state.jar(),
            headers={"User-Agent": USER_AGENT, "Accept-Language": "en"},
            timeout=httpx.Timeout(30.0, read=120.0), event_hooks={"request": [self._wait]},
        )  # fmt: skip

    async def aclose(self) -> None:
        """Close the connection pool."""
        await self._client.aclose()

    @property
    def state(self) -> SessionState:
        """The session including any cookies OLAT has refreshed since it was loaded."""
        self._state.update(self._client.cookies)
        return self._state

    async def _wait(self, _: httpx.Request) -> None:
        await asyncio.sleep(max(0.0, self._last + self._min_interval - time.monotonic()))
        self._last = time.monotonic()

    async def get_page(self, path: str) -> tuple[str, str]:
        """GET a business path, following redirects and OLAT's reload page; return path, HTML."""
        url = path
        async with self._lock:
            for _ in range(_MAX_HOPS):
                url = safety.check_safe_get(url)
                if "oow=" not in url:
                    url += ("&" if "?" in url else "?") + f"oow={self._state.window_id}"
                response = await self._client.get(url)
                if response.is_redirect:
                    url = response.headers["location"]
                elif reload := safety.reload_target(response.text):
                    url = reload + self._state.window_id
                else:
                    return url, safety.page_html(response)
        msg = f"too many redirects for {path}"
        raise OlatError(msg)

    async def get_resource(self, path: str) -> httpx.Response:
        """GET a mapper resource or token feed and return the full response."""
        async with self._lock:
            response = await self._client.get(safety.check_safe_get(path))
        return response.raise_for_status()

    async def post_event(self, page: str, event: FormEvent | ComponentEvent) -> dict[str, Any]:
        """Fire an allow-listed UI event from the HTML ``page``; return OLAT's AJAX commands."""
        action, data = event_request(page, event)
        headers = {"X-Requested-With": "XMLHttpRequest"}
        async with self._lock:
            response = await self._client.post(action, data=data, headers=headers)
        safety.check_signed_in(response.text)
        try:
            return dict(json.loads(response.text))
        except json.JSONDecodeError as exc:
            msg = "OLAT did not answer the event with AJAX commands"
            raise OlatError(msg) from exc

    @asynccontextmanager
    async def stream(self, path: str) -> AsyncIterator[httpx.Response]:
        """Stream a mapper resource (a file download)."""
        async with self._lock, self._client.stream("GET", safety.check_safe_get(path)) as response:
            yield response.raise_for_status()
