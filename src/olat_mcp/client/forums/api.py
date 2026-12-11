"""Forum calls: a forum's threads and the posts of one thread."""

from __future__ import annotations

from dataclasses import dataclass

from olat_mcp.client.ajax import command_html
from olat_mcp.client.base import ClientBase, node_path, node_url
from olat_mcp.client.errors import NotFoundError
from olat_mcp.client.forums.parse import (
    ForumPost,
    ForumThread,
    parse_forum_posts,
    parse_forum_threads,
)
from olat_mcp.client.safety import BASE_URL


@dataclass(frozen=True, slots=True)
class Thread:
    """An open forum thread."""

    url: str
    posts: list[ForumPost]


class ForumsApi(ClientBase):
    """Forum nodes."""

    async def forum_threads(self, course: str, node: str) -> list[ForumThread]:
        """Threads of a forum node, newest activity first."""
        _, html = await self._http.get_page(node_path(course, node))
        return parse_forum_threads(html)

    async def read_thread(self, course: str, node: str, index: int) -> Thread:
        """Posts of the thread at row ``index`` of :meth:`forum_threads`.

        OLAT marks the thread as read for the user, as it does in the browser.
        """
        _, html = await self._http.get_page(node_path(course, node))
        threads = parse_forum_threads(html)
        event = threads[index].open_event if 0 <= index < len(threads) else None
        if event is None:
            msg = f"no thread {index} in forum {node}"
            raise NotFoundError(msg)
        commands = await self._http.post_event(html, event)
        url = str(commands.get("businessPath") or node_url(course, node))
        return Thread(url=url, posts=parse_forum_posts(command_html(commands), BASE_URL))
