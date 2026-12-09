"""Course calls: the course list, a course's menu and the text of a node."""

from __future__ import annotations

import re
from dataclasses import replace

from olat_mcp.client.ajax import command_html
from olat_mcp.client.base import COURSES_PATH, ClientBase, node_path
from olat_mcp.client.courses.parse import Course, TreeNode, parse_courses, parse_tree
from olat_mcp.client.errors import NotFoundError, OlatError
from olat_mcp.client.events import FormEvent, parse_event
from olat_mcp.client.parsing.content import NodeContent, parse_node_content
from olat_mcp.client.safety import BASE_URL


class CoursesApi(ClientBase):
    """Courses, course menus and node pages."""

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
        words = query.casefold().split()
        hits = [
            c
            for c in await self.list_courses(include_finished=True)
            if c.key == query.strip()
            or all(w in f"{c.title} {c.reference}".casefold() for w in words)
        ]
        if len(hits) != 1:
            msg = f"{len(hits)} courses match {query!r}: {', '.join(c.title for c in hits)}"
            raise NotFoundError(msg)
        return hits[0]

    async def course_tree(self, course: str) -> list[TreeNode]:
        """The full course menu. Opens each collapsed structure node once to see inside."""
        _, html = await self._http.get_page(f"/auth/RepositoryEntry/{course}")
        nodes = parse_tree(html)
        if not nodes:
            msg = f"course {course} not found or not accessible"
            raise NotFoundError(msg)
        while collapsed := [n for n in nodes if _is_collapsed(n, nodes)]:
            _, html = await self._http.get_page(node_path(course, collapsed[0].id))
            _merge_children(nodes, parse_tree(html), collapsed[0].id)
        return nodes

    async def read_node(self, course: str, node: str) -> NodeContent:
        """Text of a course node as Markdown, with embedded single pages inlined."""
        path, html = await self._http.get_page(node_path(course, node))
        content = parse_node_content(html, BASE_URL + path)
        parts = [content.markdown]
        for src in (s for s in content.embedded if s.startswith("/m/")):
            response = await self._http.get_resource(src)
            if "html" in response.headers.get("content-type", ""):
                page = f"<div id='o_main_center_content_inner'>{response.text}</div>"
                parts.append(parse_node_content(page, str(response.url)).markdown)
        return replace(content, markdown="\n\n".join(p for p in parts if p))


def _is_collapsed(node: TreeNode, nodes: list[TreeNode]) -> bool:
    return node.has_children and not any(n.parent_id == node.id for n in nodes)


def _merge_children(nodes: list[TreeNode], fresh: list[TreeNode], parent: str) -> None:
    """Insert the children of ``parent`` from ``fresh`` right after it in ``nodes``."""
    known = {n.id for n in nodes}
    index = next(i for i, n in enumerate(nodes) if n.id == parent) + 1
    children = [n for n in fresh if n.parent_id == parent and n.id not in known]
    if not children:  # nothing new to show: stop trying to expand it
        nodes[index - 1] = replace(nodes[index - 1], has_children=False)
    nodes[index:index] = children


def _tab_event(html: str, tab: str) -> FormEvent:
    for match in re.finditer(r"o_ffXHREvent\([^)]*\)", html):
        event = parse_event(match.group())
        if isinstance(event, FormEvent) and event.params.get("tab") == tab:
            return event
    msg = f"course list tab {tab!r} not found"
    raise OlatError(msg)
