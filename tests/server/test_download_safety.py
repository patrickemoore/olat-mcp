from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
from fastmcp import Client
from fastmcp.exceptions import ToolError
from stub_client import FakeOlat

from olat_mcp.server import session
from olat_mcp.server.app import build_server
from olat_mcp.server.session import OlatSession
from olat_mcp.storage.memory import MemorySessionStore

if TYPE_CHECKING:
    from pathlib import Path


def _entries(folder: Path) -> list[Path]:
    return list(folder.iterdir())


@pytest.mark.parametrize("node", ["../../escape", "7/../..", ""])
async def test_download_rejects_non_numeric_nodes(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, node: str
) -> None:
    fake = FakeOlat()
    monkeypatch.setattr(session, "OlatClient", fake)
    server = build_server(OlatSession(MemorySessionStore), download_dir=tmp_path / "dl")
    async with Client(server) as client:
        with pytest.raises(ToolError, match="are numbers"):
            await client.call_tool("download_file", {"course": "42", "node": node, "path": "a"})
    assert _entries(tmp_path) == []
    assert fake.calls == []
