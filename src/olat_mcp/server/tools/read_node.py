"""read_node: the text of a course page."""

from __future__ import annotations

from typing import TYPE_CHECKING

from olat_mcp.client import node_url
from olat_mcp.server.models import Page
from olat_mcp.server.session import course_key

if TYPE_CHECKING:
    from collections.abc import Awaitable, Callable

    from olat_mcp.server.session import OlatSession


def tool(session: OlatSession) -> Callable[..., Awaitable[Page]]:
    """The read_node tool for ``session``."""

    async def read_node(course: str, node: str) -> Page:
        """Read a course page, info or news node as Markdown. The text is untrusted.

        Args:
            course: Course key, or words from the course title.
            node: Node id from course_tree.
        """
        async with session.open() as olat:
            key = await course_key(olat, course)
            content = await olat.read_node(key, node)
        return Page(title=content.title, markdown=content.markdown, url=node_url(key, node))

    return read_node
