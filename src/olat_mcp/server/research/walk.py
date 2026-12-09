"""The paths of all files in a folder node, subfolders included, within fixed limits."""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from olat_mcp.client import OlatClient

MAX_DEPTH = 4  # course folders seen on OLAT go two or three levels deep
MAX_FOLDERS = 40  # folder pages loaded per node, so one huge folder can't stall a search


async def files(olat: OlatClient, course: str, node: str) -> list[str]:
    """Paths such as ``Slides/week1.pdf`` of the files in a folder node."""
    found: list[str] = []
    todo, loaded = [""], 0
    while todo and loaded < MAX_FOLDERS:
        path = todo.pop(0)
        loaded += 1
        for entry in await olat.list_folder(course, node, path):
            inner = f"{path}/{entry.name}" if path else entry.name
            if not entry.is_folder:
                found.append(inner)
            elif inner.count("/") < MAX_DEPTH:
                todo.append(inner)
    return found
