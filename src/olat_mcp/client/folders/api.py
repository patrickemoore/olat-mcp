"""Folder calls: listing a folder node and downloading files from it."""

from __future__ import annotations

from pathlib import Path, PurePosixPath
from urllib.parse import quote

from olat_mcp.client.ajax import command_redirect
from olat_mcp.client.base import ClientBase, node_path
from olat_mcp.client.errors import NotFoundError, OlatError
from olat_mcp.client.folders.parse import FolderEntry, parse_folder
from olat_mcp.client.parsing.content import parse_node_content
from olat_mcp.client.safety import BASE_URL

_DEFAULT_MAX_DOWNLOAD = 200 * 1024 * 1024


def folder_path(path: str) -> str:
    """Business path suffix that opens ``path`` inside a folder node."""
    parts = [p for p in PurePosixPath("/", path).parts[1:] if p not in {"", "."}]
    if ".." in parts:
        msg = "'..' is not allowed in folder paths"
        raise ValueError(msg)
    return "/path%3D" + quote("~~" + "~~".join(parts), safe="~") + "/0" if parts else ""


class FoldersApi(ClientBase):
    """Folder nodes."""

    async def list_folder(self, course: str, node: str, path: str = "") -> list[FolderEntry]:
        """Files and subfolders at ``path`` inside a folder node."""
        _, html = await self._http.get_page(node_path(course, node) + folder_path(path))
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
        name, data = await self.read_file(course, node, path, max_bytes=max_bytes)
        out = dest / Path(name).name
        out.write_bytes(data)
        return out

    async def read_file(
        self, course: str, node: str, path: str, *, max_bytes: int = _DEFAULT_MAX_DOWNLOAD
    ) -> tuple[str, bytes]:
        """The name and bytes of the file at ``path`` in a folder node, held only in memory."""
        parent, _, name = path.strip("/").rpartition("/")
        _, html = await self._http.get_page(node_path(course, node) + folder_path(parent))
        entry = next((e for e in parse_folder(html) if e.name == name), None)
        if entry is None or entry.download is None or entry.is_folder:
            msg = f"no downloadable file {path!r} in node {node}"
            raise NotFoundError(msg)
        target = command_redirect(await self._http.post_event(html, entry.download))
        if target is None:
            msg = "OLAT did not hand out a download link"
            raise OlatError(msg)
        return name, await self._read(target, name, max_bytes)

    async def _read(self, target: str, name: str, max_bytes: int) -> bytes:
        data = bytearray()
        async with self._http.stream(target) as response:
            async for chunk in response.aiter_bytes():
                data += chunk
                if len(data) > max_bytes:
                    msg = f"{name} is larger than {max_bytes} bytes"
                    raise OlatError(msg)
        return bytes(data)
