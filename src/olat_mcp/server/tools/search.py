"""search: find courses and course pages by words, for ChatGPT deep research and others."""

from __future__ import annotations

from typing import TYPE_CHECKING

from olat_mcp.client import node_url
from olat_mcp.client.safety import BASE_URL
from olat_mcp.server.research.ids import DocId
from olat_mcp.server.research.match import score, words
from olat_mcp.server.research.models import SearchHit, SearchResults

if TYPE_CHECKING:
    from collections.abc import Awaitable, Callable

    from olat_mcp.client import OlatClient
    from olat_mcp.client.courses.parse import TreeNode
    from olat_mcp.server.research.menus import MenuCache
    from olat_mcp.server.session import OlatSession

MAX_RESULTS = 20


async def _ranked(olat: OlatClient, menus: MenuCache, query: set[str]) -> list[SearchHit]:
    scored: list[tuple[int, SearchHit]] = []
    for course in await olat.list_courses():
        name = f"{course.title} {course.reference}"
        url = f"{BASE_URL}/url/RepositoryEntry/{course.key}"
        scored.append((score(query, name), SearchHit(id=course.key, title=name, url=url)))
        # A node must match on its own title; the course's words then rank it higher.
        nodes = await menus.get(olat, course.key)
        hits = [n for n in nodes if n.depth > 0 and score(query, n.title)]
        scored += [
            (score(query, f"{name} {n.title}"), _hit(course.key, course.title, n)) for n in hits
        ]
    ranked = sorted((s for s in scored if s[0] > 0), key=lambda s: -s[0])
    return [hit for _, hit in ranked[:MAX_RESULTS]]


def _hit(key: str, course_title: str, node: TreeNode) -> SearchHit:
    title = f"{node.title} ({course_title})"
    return SearchHit(id=str(DocId(key, node.id)), title=title, url=node_url(key, node.id))


def tool(session: OlatSession, menus: MenuCache) -> Callable[..., Awaitable[SearchResults]]:
    """The search tool for ``session``."""

    async def search(query: str) -> SearchResults:
        """Use this to find OLAT courses and course pages by words from their titles.

        Searches this semester's courses and every page of their menus. Pass a result's id
        to fetch to read it.

        Args:
            query: Words such as "ATAI exam" or "machine learning slides".
        """
        wanted = words(query)
        if not wanted:
            return SearchResults(results=[])
        async with session.open() as olat:
            results = await _ranked(olat, menus, wanted)
        return SearchResults(results=results)

    return search
