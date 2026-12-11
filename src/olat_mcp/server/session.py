"""One OLAT client per tool call, one request at a time, OLAT errors as tool errors."""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from typing import TYPE_CHECKING

from fastmcp.exceptions import ToolError

from olat_mcp.client import OlatClient, OlatError, SessionExpiredError

if TYPE_CHECKING:
    from collections.abc import AsyncIterator, Callable

    from olat_mcp.client import SessionStore

SIGN_IN_AGAIN = (
    "The OLAT session has ended or was never stored. OLAT allows one sign-in at a time, so "
    "signing in to OLAT anywhere else (another browser, a phone) ends it. Sign in to "
    "lms.uzh.ch in the browser that has the olat-mcp extension, or run `olat-mcp login` on "
    "your computer (add `--to` and your instance's URL for the cloud setup). Then try again."
)


class OlatSession:
    """Opens the stored OLAT session for each tool call, one call at a time."""

    def __init__(
        self, open_store: Callable[[], SessionStore], *, min_interval: float = 0.5
    ) -> None:
        """Load the session with ``open_store`` on every call."""
        self._open_store = open_store
        self._min_interval = min_interval
        self._lock = asyncio.Lock()

    @asynccontextmanager
    async def _client(self) -> AsyncIterator[OlatClient]:
        async with (
            self._lock,
            OlatClient(self._open_store(), min_interval=self._min_interval) as olat,
        ):
            yield olat

    @asynccontextmanager
    async def open(self) -> AsyncIterator[OlatClient]:
        """A client for one tool call, with OLAT errors turned into tool errors."""
        try:
            async with self._client() as olat:
                yield olat
        except SessionExpiredError as exc:
            raise ToolError(SIGN_IN_AGAIN) from exc
        except (OlatError, ValueError) as exc:
            raise ToolError(str(exc)) from exc

    async def keep_alive(self) -> bool:
        """Touch the OLAT session so it does not idle out. False if there is none any more."""
        try:
            async with self._client() as olat:
                return await olat.keep_alive()
        except SessionExpiredError:
            return False

    async def status(self) -> tuple[bool, str | None]:
        """Whether the stored session still works, and when the student signed in."""
        alive = await self.keep_alive()
        state = self._open_store().load()
        return alive, state.signed_in_at if state else None


async def course_key(olat: OlatClient, course: str) -> str:
    """The key of ``course``, given as a key or as words from its title."""
    course = course.strip()
    return course if course.isdigit() else (await olat.find_course(course)).key
