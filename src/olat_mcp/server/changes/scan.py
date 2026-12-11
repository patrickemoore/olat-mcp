"""Collects everything in a course that can change: menu entries, files and forum threads."""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

from olat_mcp.client import node_url
from olat_mcp.client.parsing.dates import parse_date

if TYPE_CHECKING:
    from datetime import datetime

    from olat_mcp.client import OlatClient
    from olat_mcp.client.courses.parse import TreeNode


@dataclass(frozen=True, slots=True)
class Item:
    """One thing in a course. ``key`` names it for first-seen tracking."""

    kind: str
    title: str
    where: str
    url: str
    key: str
    modified: datetime | None = None


async def scan_course(olat: OlatClient, course: str) -> list[Item]:
    """Every menu entry, file (in all subfolders) and forum thread of ``course``."""
    tree = await olat.course_tree(course)
    title = tree[0].title if tree else course
    items: list[Item] = []
    for node in tree[1:]:
        url = node_url(course, node.id)
        items.append(Item("page", node.title, title, url, f"{course}/{node.id}"))
        if node.type == "folder":
            items += await _files(olat, course, node, f"{title} > {node.title}", "")
        elif node.type == "forum":
            items += await _threads(olat, course, node, f"{title} > {node.title}")
    return items


async def _files(
    olat: OlatClient, course: str, node: TreeNode, where: str, path: str
) -> list[Item]:
    items: list[Item] = []
    for entry in await olat.list_folder(course, node.id, path):
        inner = f"{path}/{entry.name}".lstrip("/")
        if entry.is_folder:
            items += await _files(olat, course, node, where, inner)
        else:
            key = f"{course}/{node.id}/{inner}/{entry.size}"
            here = f"{where}/{path}".rstrip("/")
            items.append(Item("file", entry.name, here, node_url(course, node.id), key))
    return items


async def _threads(olat: OlatClient, course: str, node: TreeNode, where: str) -> list[Item]:
    url = node_url(course, node.id)
    return [
        Item("forum thread", t.title, where, url, "", parse_date(t.last_modified))
        for t in await olat.forum_threads(course, node.id)
    ]
