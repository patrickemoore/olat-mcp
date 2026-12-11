"""Parsers for a forum's thread table and an open thread's posts."""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

from selectolax.lexbor import LexborHTMLParser

from olat_mcp.client.parsing.markdown import to_markdown
from olat_mcp.client.parsing.text import columns, form_event, number, text

if TYPE_CHECKING:
    from selectolax.lexbor import LexborNode

    from olat_mcp.client.events import FormEvent


@dataclass(frozen=True, slots=True)
class ForumThread:
    """A row of a forum's thread table."""

    index: int
    title: str
    author: str
    last_modified: str
    posts: int
    unread: int
    open_event: FormEvent | None


@dataclass(frozen=True, slots=True)
class ForumPost:
    """One message in a forum thread."""

    title: str
    author: str
    date: str
    markdown: str


def parse_forum_threads(html: str) -> list[ForumThread]:
    """Parse the thread table of a forum node."""
    table = LexborHTMLParser(html).css_first("table:has(th.o_col_thread)")
    if table is None:
        return []
    return [_thread(i, columns(table, row)) for i, row in enumerate(table.css("tbody tr"))]


def _thread(index: int, cells: dict[str, LexborNode]) -> ForumThread:
    title = cells.get("o_col_thread")
    return ForumThread(
        index=index,
        title=text(title),
        author=text(cells.get("o_col_creator")),
        last_modified=text(cells.get("o_col_lastModified")),
        posts=number(text(cells.get("o_col_totalMessages"))),
        unread=number(text(cells.get("o_col_unreadMessages"))),
        open_event=form_event(title.css_first("a") if title else None),
    )


def parse_forum_posts(html: str, base_url: str) -> list[ForumPost]:
    """Parse the messages of an open forum thread."""
    return [_post(m, base_url) for m in LexborHTMLParser(html).css(".o_forum_message")]


def _post(message: LexborNode, base_url: str) -> ForumPost:
    body = message.css_first(".o_forum_message_body")
    return ForumPost(
        title=text(message.css_first(".o_forum_message_title")),
        author=text(message.css_first(".o_author")),
        date=text(message.css_first(".o_date")).removeprefix("Created on ").strip(),
        markdown=to_markdown(body, base_url) if body else "",
    )
