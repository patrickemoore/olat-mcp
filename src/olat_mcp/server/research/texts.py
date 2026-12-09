"""The text of recently read files, shared by read_file and fetch.

Files are downloaded into memory and dropped once their text is out. The text of the last
few files stays in memory for a while, so reading on in a long file needs no new download.
"""

from __future__ import annotations

import asyncio
from typing import TYPE_CHECKING

from olat_mcp.extract import extract, paginate
from olat_mcp.server.cache import TtlCache

if TYPE_CHECKING:
    from olat_mcp.client import OlatClient

MAX_FILE_BYTES = 40 * 1024 * 1024  # leaves room in a 512 MiB Cloud Run instance
TTL, FILES = 10 * 60, 4


class FileTexts:
    """File texts by course, node and path, split into parts."""

    def __init__(self) -> None:
        """Start with nothing in memory."""
        self._texts: TtlCache[tuple[str, str, str], tuple[str, list[str]]] = TtlCache(TTL, FILES)

    async def get(
        self, olat: OlatClient, course: str, node: str, path: str
    ) -> tuple[str, list[str]]:
        """The file name and the parts of its text; an empty ``path`` means a document node."""
        cached = self._texts.get((course, node, path))
        if cached is not None:
            return cached
        name, data = await (
            olat.read_file(course, node, path, max_bytes=MAX_FILE_BYTES)
            if path
            else olat.read_document(course, node, max_bytes=MAX_FILE_BYTES)
        )
        doc = await asyncio.to_thread(extract, name, data)  # parsing a big PDF takes seconds
        parts = paginate(doc.sections) or [doc.empty_note or "(the file has no text)"]
        return self._texts.put((course, node, path), (name, parts))
