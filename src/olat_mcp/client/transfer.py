"""Fetching a file OLAT handed out a download link for, into memory, within a size limit."""

from __future__ import annotations

import re
from typing import TYPE_CHECKING
from urllib.parse import unquote

from olat_mcp.client.errors import OlatError

if TYPE_CHECKING:
    from olat_mcp.client.http import OlatHttp

_STAR_NAME = re.compile(r"filename\*\s*=\s*[\w-]+'[^']*'([^;]+)", re.IGNORECASE)
_NAME = re.compile(r'filename\s*=\s*"?([^";]+)"?', re.IGNORECASE)


def attachment_name(disposition: str) -> str | None:
    """The file name in a ``Content-Disposition`` header, if it has one."""
    if star := _STAR_NAME.search(disposition):
        return unquote(star.group(1).strip())
    plain = _NAME.search(disposition)
    return plain.group(1).strip() if plain else None


async def fetch_file(http: OlatHttp, target: str, max_bytes: int) -> tuple[bytes, str | None]:
    """The bytes at mapper URL ``target`` and the file name OLAT gives them.

    Raises:
        OlatError: If the file is larger than ``max_bytes``.
    """
    data = bytearray()
    async with http.stream(target) as response:
        name = attachment_name(response.headers.get("content-disposition", ""))
        async for chunk in response.aiter_bytes():
            data += chunk
            if len(data) > max_bytes:
                msg = f"{name or 'the file'} is larger than {max_bytes} bytes"
                raise OlatError(msg)
    return bytes(data), name
