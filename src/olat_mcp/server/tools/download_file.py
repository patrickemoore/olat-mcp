"""download_file: save a file to the user's computer. Only offered when running locally."""

from __future__ import annotations

from typing import TYPE_CHECKING

from olat_mcp.server.session import course_key

if TYPE_CHECKING:
    from collections.abc import Awaitable, Callable
    from pathlib import Path

    from olat_mcp.server.session import OlatSession


def tool(session: OlatSession, download_dir: Path) -> Callable[..., Awaitable[str]]:
    """The download_file tool for ``session``, saving under ``download_dir``."""

    async def download_file(course: str, node: str, path: str) -> str:
        """Save a file from a folder node to the download folder and return where it went.

        Args:
            course: Course key, or words from the course title.
            node: Id of a folder node from course_tree.
            path: File path inside the node, such as "Slides/week1.pdf".
        """
        async with session.open() as olat:
            key = await course_key(olat, course)
            if not (key.isdigit() and node.isdigit()):
                msg = "course and node ids are numbers"
                raise ValueError(msg)
            target = download_dir / key / node
            target.mkdir(parents=True, exist_ok=True)
            return str(await olat.download(key, node, path, target))

    return download_file
