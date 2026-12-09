"""Course menus kept for a few minutes, so repeated searches don't reload every course."""

from __future__ import annotations

import time
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from collections.abc import Callable

    from olat_mcp.client import OlatClient
    from olat_mcp.client.courses.parse import TreeNode

TTL = 10 * 60  # seconds; menus change rarely, and a stale one only misses a new node


class MenuCache:
    """Course menus by course key, each reloaded once it is ``ttl`` seconds old."""

    def __init__(self, ttl: float = TTL, clock: Callable[[], float] = time.monotonic) -> None:
        """Keep menus for ``ttl`` seconds as measured by ``clock``."""
        self._ttl = ttl
        self._clock = clock
        self._menus: dict[str, tuple[float, list[TreeNode]]] = {}

    async def get(self, olat: OlatClient, course: str) -> list[TreeNode]:
        """The menu of ``course``, from memory if it is fresh enough."""
        now = self._clock()
        cached = self._menus.get(course)
        if cached is not None and now - cached[0] < self._ttl:
            return cached[1]
        nodes = await olat.course_tree(course)
        self._menus[course] = (now, nodes)
        return nodes
