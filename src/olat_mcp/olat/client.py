"""High-level, read-only access to UZH OLAT for one user."""

from __future__ import annotations

import re
from dataclasses import dataclass, replace
from pathlib import Path, PurePosixPath
from typing import TYPE_CHECKING, Self
from urllib.parse import quote

from olat_mcp.olat.errors import NotFoundError, OlatError, SessionExpiredError
from olat_mcp.olat.events import ComponentEvent, parse_event
from olat_mcp.olat.feeds import (
    CalendarEvent,
    FeedItem,
    check_feed_url,
    parse_ical,
    parse_rss,
)
from olat_mcp.olat.http import BASE_URL, OlatHttp, command_html, command_redirect
from olat_mcp.olat.parse import (
    Course,
    FolderEntry,
    ForumPost,
    ForumThread,
    NodeContent,
    TreeNode,
    parse_courses,
    parse_folder,
    parse_forum_posts,
    parse_forum_threads,
    parse_node_content,
    parse_tree,
)

if TYPE_CHECKING:
    import httpx

    from olat_mcp.olat.session import SessionStore

COURSES_PATH = "/auth/MyCoursesSite/0"
_RSS_URL = re.compile(r"https://lms\.uzh\.ch/rss/personal/[^\"'\s<\\]+")
_DEFAULT_MAX_DOWNLOAD = 200 * 1024 * 1024


def node_url(course: str, node: str) -> str:
    """Public deep link to a course node, for showing to the user."""
    return f"{BASE_URL}/url/RepositoryEntry/{course}/CourseNode/{node}"


def folder_path(path: str) -> str:
    """Business path suffix that opens ``path`` inside a folder node."""
    parts = [p for p in PurePosixPath("/", path).parts[1:] if p not in {"", "."}]
    if ".." in parts:
        msg = "'..' is not allowed in folder paths"
        raise ValueError(msg)
    if not parts:
        return ""
    return "/path%3D" + quote("~~" + "~~".join(parts), safe="~") + "/0"


@dataclass(frozen=True)
class Thread:
    """An open forum thread."""

    url: str
    posts: list[ForumPost]


class OlatClient:
    """Read-only OLAT client for the user whose session is in ``store``."""

    def __init__(
        self,
        store: SessionStore,
        *,
        min_interval: float = 0.5,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        """Load the session from ``store``; raise if there is none."""
        state = store.load()
        if state is None:
            msg = "no OLAT session stored; sign in first"
            raise SessionExpiredError(msg)
        self._store = store
        self._http = OlatHttp(state, min_interval=min_interval, transport=transport)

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

    async def list_courses(self, *, include_finished: bool = False) -> list[Course]:
        """Courses on the user's list: active ones, plus finished ones if asked."""
        _, html = await self._http.get_page(COURSES_PATH)
        courses = parse_courses(html)
        if include_finished:
            commands = await self._http.post_event(html, _tab_event(html, "Closed"))
            seen = {c.key for c in courses}
            courses += [c for c in parse_courses(command_html(commands)) if c.key not in seen]
        return courses

    async def find_course(self, query: str) -> Course:
        """Find a course by key, or by words that all appear in its title or reference."""
        courses = await self.list_courses(include_finished=True)
        words = query.casefold().split()
        hits = [
            c
            for c in courses
            if c.key == query.strip()
            or all(w in f"{c.title} {c.reference}".casefold() for w in words)
        ]
        if len(hits) != 1:
            names = ", ".join(c.title for c in hits) or "none"
            msg = f"{len(hits)} courses match {query!r}: {names}"
            raise NotFoundError(msg)
        return hits[0]

    async def course_tree(self, course: str) -> list[TreeNode]:
        """The full course menu. Opens each collapsed structure node once to see inside."""
        _, html = await self._http.get_page(f"/auth/RepositoryEntry/{course}")
        nodes = parse_tree(html)
        if not nodes:
            msg = f"course {course} not found or not accessible"
            raise NotFoundError(msg)
        expanded: set[str] = set()
        while pending := [
            n
            for n in nodes
            if n.has_children
            and n.id not in expanded
            and not any(c.parent_id == n.id for c in nodes)
        ]:
            node = pending[0]
            expanded.add(node.id)
            _, html = await self._http.get_page(_node_path(course, node.id))
            known = {n.id for n in nodes}
            for child in parse_tree(html):
                if child.id not in known:
                    nodes.insert(_after_subtree(nodes, child.parent_id), child)
                    known.add(child.id)
        return nodes

    async def read_node(self, course: str, node: str) -> NodeContent:
        """Text of a course node as Markdown, with embedded single pages inlined."""
        path, html = await self._http.get_page(_node_path(course, node))
        content = parse_node_content(html, BASE_URL + path)
        parts = [content.markdown]
        for src in content.embedded:
            if not src.startswith("/m/"):
                continue
            response = await self._http.get_resource(src)
            if "html" in response.headers.get("content-type", ""):
                inner = parse_node_content(
                    f"<div id='o_main_center_content_inner'>{response.text}</div>",
                    str(response.url),
                )
                parts.append(inner.markdown)
        return replace(content, markdown="\n\n".join(p for p in parts if p))

    async def list_folder(self, course: str, node: str, path: str = "") -> list[FolderEntry]:
        """Files and subfolders at ``path`` inside a folder node."""
        _, html = await self._http.get_page(_node_path(course, node) + folder_path(path))
        if not parse_node_content(html, BASE_URL).is_folder:
            msg = f"node {node} is not a folder or not accessible"
            raise NotFoundError(msg)
        return parse_folder(html)

    async def download(
        self,
        course: str,
        node: str,
        path: str,
        dest: Path,
        *,
        max_bytes: int = _DEFAULT_MAX_DOWNLOAD,
    ) -> Path:
        """Save the file at ``path`` in a folder node into directory ``dest``."""
        parent, _, name = path.strip("/").rpartition("/")
        _, html = await self._http.get_page(_node_path(course, node) + folder_path(parent))
        entry = next((e for e in parse_folder(html) if e.name == name), None)
        if entry is None or entry.download is None or entry.is_folder:
            msg = f"no downloadable file {path!r} in node {node}"
            raise NotFoundError(msg)
        target = command_redirect(await self._http.post_event(html, entry.download))
        if target is None:
            msg = "OLAT did not hand out a download link"
            raise OlatError(msg)
        out = dest / Path(name).name
        written = 0
        async with self._http.stream(target) as response:
            with out.open("wb") as file:
                async for chunk in response.aiter_bytes():
                    written += len(chunk)
                    if written > max_bytes:
                        file.close()
                        out.unlink()
                        msg = f"{name} is larger than {max_bytes} bytes"
                        raise OlatError(msg)
                    file.write(chunk)
        return out

    async def forum_threads(self, course: str, node: str) -> list[ForumThread]:
        """Threads of a forum node, newest activity first."""
        _, html = await self._http.get_page(_node_path(course, node))
        return parse_forum_threads(html)

    async def read_thread(self, course: str, node: str, index: int) -> Thread:
        """Posts of the thread at row ``index`` of :meth:`forum_threads`.

        OLAT marks the thread as read for the user, as it does in the browser.
        """
        _, html = await self._http.get_page(_node_path(course, node))
        threads = parse_forum_threads(html)
        if not 0 <= index < len(threads) or threads[index].open_event is None:
            msg = f"no thread {index} in forum {node}"
            raise NotFoundError(msg)
        commands = await self._http.post_event(html, threads[index].open_event)  # type: ignore[arg-type]
        url = str(commands.get("businessPath") or node_url(course, node))
        return Thread(url=url, posts=parse_forum_posts(command_html(commands), BASE_URL))

    async def find_news_feed_url(self) -> str:
        """Look up the personal RSS feed URL on the subscriptions page."""
        _, html = await self._http.get_page(COURSES_PATH)
        home = re.search(r"/auth/HomeSite/(\d+)", html)
        if home is None:
            msg = "could not find the user's home page link"
            raise OlatError(msg)
        _, html = await self._http.get_page(f"/auth/HomeSite/{home.group(1)}/notifications/0")
        tab = next(
            (
                e
                for m in re.finditer(r"o_XHREvent\([^)]*'taid','\d+'[^)]*\)", html)
                if isinstance(e := parse_event(m.group()), ComponentEvent)
                and e.params.get("taid") == "2"
            ),
            None,
        )
        if tab is None:
            msg = "could not find the RSS tab on the subscriptions page"
            raise OlatError(msg)
        commands = await self._http.post_event(html, tab)
        found = _RSS_URL.search(command_html(commands))
        if found is None:
            msg = "OLAT did not show a personal RSS feed URL"
            raise OlatError(msg)
        return found.group()

    async def news(self, feed_url: str) -> list[FeedItem]:
        """Items of the personal subscription news feed."""
        response = await self._http.get_resource(check_feed_url(feed_url))
        return parse_rss(response.text)

    async def calendar(self, feed_url: str) -> list[CalendarEvent]:
        """Events of an OLAT iCal feed."""
        response = await self._http.get_resource(check_feed_url(feed_url))
        return parse_ical(response.text)


def _node_path(course: str, node: str) -> str:
    if not (course.isdigit() and node.isdigit()):
        msg = "course and node ids are numbers"
        raise ValueError(msg)
    return f"/auth/RepositoryEntry/{course}/CourseNode/{node}"


def _after_subtree(nodes: list[TreeNode], parent_id: str | None) -> int:
    """Index just after ``parent_id`` and everything already listed below it."""
    index = next(i for i, n in enumerate(nodes) if n.id == parent_id)
    depth = nodes[index].depth
    index += 1
    while index < len(nodes) and nodes[index].depth > depth:
        index += 1
    return index


def _tab_event(html: str, tab: str) -> ComponentEvent:
    for match in re.finditer(r"o_ffXHREvent\([^)]*\)", html):
        event = parse_event(match.group())
        if event is not None and getattr(event, "params", {}).get("tab") == tab:
            return event  # type: ignore[return-value]
    msg = f"course list tab {tab!r} not found"
    raise OlatError(msg)
