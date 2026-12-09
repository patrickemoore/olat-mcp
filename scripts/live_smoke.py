"""Smoke test against the real lms.uzh.ch with your own session. Never runs in CI.

Reads the session saved by ``olat-mcp login`` from the OS keychain, or takes a
``JSESSIONID`` from the ``OLAT_JSESSIONID`` environment variable (copy it from the
browser's developer tools while signed in). Runs every read-only client call once on the
first course that has the node type it needs, and prints a short report: compare it with
what the browser shows for the same course.

    uv run python scripts/live_smoke.py [course-key]
"""

from __future__ import annotations

import asyncio
import os
import sys
import tempfile
from pathlib import Path
from typing import TYPE_CHECKING

from olat_mcp.client import Cookie, OlatClient, SessionState, SessionStore
from olat_mcp.storage.keychain import KeychainSessionStore
from olat_mcp.storage.memory import MemorySessionStore

if TYPE_CHECKING:
    from olat_mcp.client.courses.parse import TreeNode


def _store() -> SessionStore:
    cookie = os.environ.get("OLAT_JSESSIONID")
    if cookie:
        return MemorySessionStore(SessionState([Cookie("JSESSIONID", cookie)], window_id="1"))
    return KeychainSessionStore()


def _report(label: str, value: object) -> None:
    sys.stdout.write(f"{label:<14} {value}\n")


def _first(nodes: list[TreeNode], kind: str) -> TreeNode | None:
    return next((n for n in nodes if n.type == kind), None)


async def _course_checks(olat: OlatClient, course: str) -> None:
    nodes = await olat.course_tree(course)
    _report("menu", f"{len(nodes)} nodes in course {course}")
    if page := _first(nodes, "page"):
        content = await olat.read_node(course, page.id)
        _report("page", f"{page.title!r}: {len(content.markdown)} characters")
    if folder := _first(nodes, "folder"):
        await _folder_checks(olat, course, folder)
    if forum := _first(nodes, "forum"):
        threads = await olat.forum_threads(course, forum.id)
        _report("forum", f"{forum.title!r}: {len(threads)} threads")
        if threads:
            thread = await olat.read_thread(course, forum.id, 0)
            _report("thread", f"{threads[0].title!r}: {len(thread.posts)} posts")


async def _folder_checks(olat: OlatClient, course: str, folder: TreeNode) -> None:
    entries = await olat.list_folder(course, folder.id)
    _report("folder", f"{folder.title!r}: {len(entries)} entries")
    file = next((e for e in entries if not e.is_folder and e.download), None)
    if file is not None:
        with tempfile.TemporaryDirectory() as tmp:
            saved = await olat.download(course, folder.id, file.name, Path(tmp))
            _report("download", f"{file.name!r}: {saved.stat().st_size} bytes")


async def _feed_checks(olat: OlatClient) -> None:
    url = await olat.find_news_feed_url()
    _report("news", f"{len(await olat.news(url))} items in the personal RSS feed")


async def main(course: str | None) -> int:
    """Run the checks; return the exit code."""
    async with OlatClient(_store()) as olat:
        alive = await olat.keep_alive()
        _report("session", "signed in" if alive else "expired: sign in again")
        if not alive:
            return 1
        courses = await olat.list_courses(include_finished=True)
        _report("courses", ", ".join(c.title for c in courses) or "none")
        if course or courses:
            await _course_checks(olat, course or courses[0].key)
        await _feed_checks(olat)
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else None)))
