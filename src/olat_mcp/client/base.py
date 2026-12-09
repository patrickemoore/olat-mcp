"""The part of the client every area builds on: the session and the HTTP connection."""

from __future__ import annotations

from typing import TYPE_CHECKING, Self

from olat_mcp.client.errors import SessionExpiredError
from olat_mcp.client.http import OlatHttp
from olat_mcp.client.safety import BASE_URL

if TYPE_CHECKING:
    from olat_mcp.client.session import SessionStore

COURSES_PATH = "/auth/MyCoursesSite/0"


def node_path(course: str, node: str) -> str:
    """Business path of a course node; ids must be numbers so nothing else can be smuggled in."""
    if not (course.isdigit() and node.isdigit()):
        msg = "course and node ids are numbers"
        raise ValueError(msg)
    return f"/auth/RepositoryEntry/{course}/CourseNode/{node}"


def node_url(course: str, node: str) -> str:
    """Public deep link to a course node, for showing to the user."""
    return f"{BASE_URL}/url/RepositoryEntry/{course}/CourseNode/{node}"


class ClientBase:
    """Holds the session for one user; the area mixins add the actual calls."""

    def __init__(self, store: SessionStore, *, min_interval: float = 0.5) -> None:
        """Load the session from ``store``; raise if there is none."""
        state = store.load()
        if state is None:
            msg = "no OLAT session stored; sign in first"
            raise SessionExpiredError(msg)
        self._store = store
        self._http = OlatHttp(state, min_interval=min_interval)

    async def __aenter__(self) -> Self:
        """Use as an async context manager."""
        return self

    async def __aexit__(self, *_: object) -> None:
        """Save refreshed cookies and close."""
        await self.aclose()

    async def aclose(self) -> None:
        """Save refreshed cookies and close the connection pool."""
        self._store.save(self._http.state)
        await self._http.aclose()

    async def keep_alive(self) -> bool:
        """Touch the session so it does not idle out. False if it has already expired."""
        try:
            await self._http.get_page(COURSES_PATH)
        except SessionExpiredError:
            return False
        self._store.save(self._http.state)
        return True
