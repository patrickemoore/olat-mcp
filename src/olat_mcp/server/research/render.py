"""Plain-text renderings of a course menu and a folder listing, for fetch."""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from olat_mcp.client.courses.parse import TreeNode
    from olat_mcp.client.folders.parse import FolderEntry


def outline(nodes: list[TreeNode]) -> str:
    """The menu as a nested Markdown list, with each node's type and fetch id suffix."""
    return "\n".join(f"{'  ' * n.depth}- {n.title} ({n.type}, node {n.id})" for n in nodes)


def folder(entries: list[FolderEntry]) -> str:
    """The files and subfolders of a folder as a Markdown list."""
    lines = [f"- {e.name}/" if e.is_folder else f"- {e.name} ({e.type}, {e.size})" for e in entries]
    return "## Files\n\n" + ("\n".join(lines) or "(empty)")
