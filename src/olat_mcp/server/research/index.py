"""What search looks through in one course: its menu, page text, file names, forum threads.

Thread posts are not read, because opening a thread marks it as read on OLAT.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

from olat_mcp.client import node_url
from olat_mcp.client.safety import BASE_URL
from olat_mcp.server.research.ids import DocId
from olat_mcp.server.research.match import words
from olat_mcp.server.research.walk import files

if TYPE_CHECKING:
    from olat_mcp.client import OlatClient
    from olat_mcp.client.courses.parse import Course, TreeNode


@dataclass(frozen=True, slots=True)
class Entry:
    """One thing search can find, with the words of its title and of its text."""

    id: DocId
    title: str
    url: str
    title_words: frozenset[str]
    text_words: frozenset[str] = frozenset()


def _entry(doc: DocId, title: str, own: str, text: str = "") -> Entry:
    url = (
        node_url(doc.course, doc.node)
        if doc.node
        else f"{BASE_URL}/url/RepositoryEntry/{doc.course}"
    )
    return Entry(doc, title, url, frozenset(words(own)), frozenset(words(text)))


async def course_entries(olat: OlatClient, course: Course, menu: list[TreeNode]) -> list[Entry]:
    """Everything search can find in ``course``, whose menu is ``menu``."""
    name = f"{course.title} {course.reference}"
    found = [_entry(DocId(course.key), name, name)]
    for node in (n for n in menu if n.depth > 0):
        found += await _node_entries(olat, course, node)
    return found


async def _node_entries(olat: OlatClient, course: Course, node: TreeNode) -> list[Entry]:
    doc, where = DocId(course.key, node.id), f"({course.title})"
    if node.type == "page":
        text = (await olat.read_node(course.key, node.id)).markdown
        return [_entry(doc, f"{node.title} {where}", node.title, text)]
    found = [_entry(doc, f"{node.title} {where}", node.title)]
    if node.type == "folder":
        found += [
            _entry(doc._replace(file=path), f"{path} in {node.title} {where}", path)
            for path in await files(olat, course.key, node.id)
        ]
    elif node.type == "forum":
        found += [
            _entry(doc._replace(thread=t.index), f"{t.title} in {node.title} {where}", t.title)
            for t in await olat.forum_threads(course.key, node.id)
        ]
    return found
