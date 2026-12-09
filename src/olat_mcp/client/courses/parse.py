"""Parsers for the course list and the course menu."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import TYPE_CHECKING

from selectolax.lexbor import LexborHTMLParser

from olat_mcp.client.parsing.text import text

if TYPE_CHECKING:
    from selectolax.lexbor import LexborNode

_COURSE_KEY = re.compile(r"/RepositoryEntry/(\d+)")
# Course menu icon classes are o_<code>_icon; these are the common node types.
NODE_TYPES = {
    "CourseModule": "course", "st": "structure", "sp": "page", "bc": "folder",
    "fo": "forum", "blog": "blog", "info": "info", "infomsg": "info", "co": "contact",
    "tu": "external", "ll": "links", "cal": "calendar", "gta": "task", "ta": "task",
    "iqtest": "test", "iqself": "self-test", "iqsurv": "survey", "survey": "survey",
    "en": "enrolment", "ms": "assessment", "wiki": "wiki", "podcast": "podcast",
    "video": "video", "document": "document", "cp": "content-package", "scorm": "scorm",
}  # fmt: skip
_ICON = re.compile(r"(?<!\S)o_(\w+?)_icon(?!\S)")


@dataclass(frozen=True)
class Course:
    """A course on the user's course list."""

    key: str
    title: str
    reference: str
    semester: str


@dataclass(frozen=True)
class TreeNode:
    """One entry of a course menu."""

    id: str
    title: str
    type: str
    depth: int
    parent_id: str | None
    has_children: bool


def parse_courses(html: str) -> list[Course]:
    """Parse the course list (``/auth/MyCoursesSite/0`` or a tab of it)."""
    courses: list[Course] = []
    for item in LexborHTMLParser(html).css(".o_repo_entry_list_item"):
        link = item.css_first("h3 a[href*='RepositoryEntry']")
        if link and (match := _COURSE_KEY.search(link.attributes.get("href") or "")):
            reference, semester = item.css_first(".o_external_ref"), item.css_first(".o_lifecycle")
            courses.append(Course(match.group(1), text(link), text(reference), text(semester)))
    return courses


def parse_tree(html: str) -> list[TreeNode]:
    """Parse the course menu. Collapsed branches only show once a node in them is opened."""
    return [_tree_node(li) for li in LexborHTMLParser(html).css(".o_tree li[data-nodeid]")]


def _tree_node(li: LexborNode) -> TreeNode:
    div = next((c for c in li.iter() if c.tag == "div"), None)
    link = div.css_first(".o_tree_link a") if div else None
    icon = link.css_first("i.o_icon") if link else None
    codes = _ICON.findall((icon.attributes.get("class") or "") if icon else "")
    ancestors = _node_ancestors(li)
    return TreeNode(
        id=li.attributes.get("data-nodeid") or "",
        title=(link.attributes.get("title") or text(link)) if link else "",
        type=next((NODE_TYPES[c] for c in codes if c in NODE_TYPES), ""),
        depth=len(ancestors),
        parent_id=ancestors[0].attributes.get("data-nodeid") if ancestors else None,
        has_children=li.attributes.get("aria-expanded") is not None,
    )


def _node_ancestors(li: LexborNode) -> list[LexborNode]:
    found: list[LexborNode] = []
    node = li.parent
    while node is not None:
        if node.tag == "li" and "data-nodeid" in node.attributes:
            found.append(node)
        node = node.parent
    return found
