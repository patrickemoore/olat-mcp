"""Plain-text renderings of a course menu and a folder listing, for fetch."""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from olat_mcp.client.courses.parse import TreeNode
    from olat_mcp.client.folders.parse import FolderEntry
    from olat_mcp.client.forums.parse import ForumPost

FETCH_PARTS = 5  # about 25,000 tokens; ChatGPT deep research reads files only through fetch


def outline(nodes: list[TreeNode]) -> str:
    """The menu as a nested Markdown list, with each node's type and fetch id suffix."""
    return "\n".join(f"{'  ' * n.depth}- {n.title} ({n.type}, node {n.id})" for n in nodes)


def folder(entries: list[FolderEntry]) -> str:
    """The files and subfolders of a folder as a Markdown list."""
    lines = [f"- {e.name}/" if e.is_folder else f"- {e.name} ({e.type}, {e.size})" for e in entries]
    return "## Files\n\n" + ("\n".join(lines) or "(empty)")


def file_text(parts: list[str], limit: int = FETCH_PARTS) -> str:
    """The first ``limit`` parts of a file's text, with a note if there is more."""
    text = "\n\n".join(parts[:limit])
    rest = len(parts) - limit
    return text if rest <= 0 else f"{text}\n\n({rest} more parts: read them with read_file.)"


def posts(thread: list[ForumPost]) -> str:
    """The posts of a forum thread, oldest first, as Markdown."""
    return "\n\n".join(_post(p) for p in thread)


def _post(post: ForumPost) -> str:
    # Every line of the body is quoted, so a post can't fake a heading for another post.
    body = "\n".join(f"> {line}" for line in post.markdown.splitlines())
    title, author = _one_line(post.title), _one_line(post.author)
    return f"### {title}\n\n{author}, {post.date}\n\n{body}"


def _one_line(text: str) -> str:
    return " ".join(text.split())
