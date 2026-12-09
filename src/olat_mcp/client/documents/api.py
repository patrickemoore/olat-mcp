"""Reading the file of a document node through its Download button."""

from __future__ import annotations

from selectolax.lexbor import LexborHTMLParser

from olat_mcp.client.ajax import command_redirect
from olat_mcp.client.base import ClientBase, node_path
from olat_mcp.client.errors import NotFoundError, OlatError
from olat_mcp.client.events import ComponentEvent, parse_event
from olat_mcp.client.transfer import fetch_file

_DEFAULT_MAX_DOWNLOAD = 200 * 1024 * 1024


def download_event(html: str) -> ComponentEvent | None:
    """The event of a document node's Download button, if the page has one."""
    for link in LexborHTMLParser(html).css("a[onclick*='run.download']"):
        event = parse_event(link.attributes.get("onclick"))
        if isinstance(event, ComponentEvent) and event.params.get("cid") == "run.download":
            return event
    return None


class DocumentsApi(ClientBase):
    """Document nodes."""

    async def read_document(
        self, course: str, node: str, *, max_bytes: int = _DEFAULT_MAX_DOWNLOAD
    ) -> tuple[str, bytes]:
        """The file name and bytes of a document node's file, held only in memory."""
        _, html = await self._http.get_page(node_path(course, node))
        event = download_event(html)
        if event is None:
            msg = f"node {node} is not a document or offers no download"
            raise NotFoundError(msg)
        target = command_redirect(await self._http.post_event(html, event))
        if target is None:
            msg = "OLAT did not hand out a download link"
            raise OlatError(msg)
        data, name = await fetch_file(self._http, target, max_bytes)
        return name or f"node {node}", data
