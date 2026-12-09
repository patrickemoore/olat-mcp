"""A stand-in for OlatClient, so the tool tests need no HTML or network."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any, Self

from fastmcp import Client

from olat_mcp.client import SessionExpiredError
from olat_mcp.client.courses.parse import Course, TreeNode
from olat_mcp.client.feeds.rss import FeedItem
from olat_mcp.client.folders.parse import FolderEntry
from olat_mcp.client.forums.api import Thread
from olat_mcp.client.forums.parse import ForumPost, ForumThread
from olat_mcp.client.parsing.content import NodeContent
from olat_mcp.server.app import build_server

if TYPE_CHECKING:
    from pathlib import Path

    from olat_mcp.server.session import OlatSession

COURSE = Course("17913872528", "Advanced Topics in AI", "ATAI HS26", "HS26")
FEED = "https://lms.uzh.ch/rss/personal/someone/token/olat.rss"
TREE = [
    TreeNode("1", "ATAI", "course", 0, None, has_children=True),
    TreeNode("2", "Materials", "folder", 1, "1", has_children=False),
]
FILES = [
    FolderEntry("Slides", is_folder=True, type="Folder", size="", created_by="", download=None),
    FolderEntry("a.pdf", is_folder=False, type="PDF", size="1 MB", created_by="T", download=None),
]
NEWS = [
    FeedItem("old", "l1", datetime(2026, 11, 1, tzinfo=UTC), "x"),
    FeedItem("new", "l2", datetime(2026, 12, 8, tzinfo=UTC), "y"),
    FeedItem("undated", "l3", None, "z"),
]
THREAD = Thread("https://lms.uzh.ch/x", [ForumPost("Exam?", "A", "1.12.2026", "When?")])
ANSWERS: dict[str, object] = {
    "list_courses": [COURSE],
    "find_course": COURSE,
    "course_tree": TREE,
    "read_node": NodeContent("Welcome", "# Welcome", [], is_folder=False),
    "list_folder": FILES,
    "forum_threads": [ForumThread(0, "Exam?", "A", "1.12.2026", 3, 1, None)],
    "read_thread": THREAD,
    "find_news_feed_url": FEED,
    "news": NEWS,
}


@dataclass
class FakeOlat:
    """Answers every client call with canned data, records it, and can be told to fail."""

    fail: Exception | None = None
    alive: bool = True
    calls: list[tuple[str, tuple[object, ...]]] = field(default_factory=list)

    def __call__(self, store: object, *, min_interval: float) -> Self:
        del store, min_interval
        if isinstance(self.fail, SessionExpiredError):
            raise self.fail
        return self

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(self, *_: object) -> None:
        return None

    def __getattr__(self, name: str) -> Any:  # noqa: ANN401 - any client method
        async def method(*args: object, **kwargs: object) -> object:
            self.calls.append((name, args + tuple(kwargs.values())))
            if self.fail is not None:
                raise self.fail
            return self.alive if name == "keep_alive" else ANSWERS[name]

        return method

    async def download(self, course: str, node: str, path: str, dest: Path) -> Path:
        self.calls.append(("download", (course, node, path)))
        out = dest / "a.pdf"
        out.write_bytes(b"%PDF")
        return out


async def call(session: OlatSession, name: str, **args: object) -> Any:  # noqa: ANN401
    """Call tool ``name`` through a real MCP client and return its structured result."""
    async with Client(build_server(session)) as client:
        result = await client.call_tool(name, args)
    return result.structured_content
