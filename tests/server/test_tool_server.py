from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
from fastmcp import Client
from fastmcp.exceptions import ToolError
from stub_client import FakeOlat, call

from olat_mcp.client import NotFoundError, SessionExpiredError
from olat_mcp.server import session
from olat_mcp.server.app import build_server
from olat_mcp.server.session import SIGN_IN_AGAIN, OlatSession
from olat_mcp.storage.memory import MemorySessionStore

if TYPE_CHECKING:
    from pathlib import Path

ALL_TOOLS = {
    "list_courses",
    "course_tree",
    "read_file",
    "read_node",
    "list_folder",
    "download_file",
    "forum_threads",
    "read_thread",
    "whats_new",
    "deadlines",
    "grades",
    "session_status",
    "search",
    "fetch",
}


@pytest.fixture
def fake(monkeypatch: pytest.MonkeyPatch) -> FakeOlat:
    olat = FakeOlat()
    monkeypatch.setattr(session, "OlatClient", olat)
    return olat


@pytest.fixture
def olat_session() -> OlatSession:
    return OlatSession(MemorySessionStore, min_interval=0)


async def test_tools_are_read_only_and_documented(
    olat_session: OlatSession, tmp_path: Path
) -> None:
    async with Client(build_server(olat_session, download_dir=tmp_path)) as client:
        listed = {t.name: t for t in await client.list_tools()}
    assert set(listed) == ALL_TOOLS
    for tool in listed.values():
        assert tool.annotations is not None
        assert tool.annotations.read_only_hint is True
        assert tool.description
    assert "words from the course title" in str(listed["course_tree"].input_schema)


async def test_no_download_tool_without_a_download_folder(olat_session: OlatSession) -> None:
    async with Client(build_server(olat_session)) as client:
        names = {t.name for t in await client.list_tools()}
    assert names == ALL_TOOLS - {"download_file"}


async def test_expired_session_asks_to_sign_in_again(
    fake: FakeOlat, olat_session: OlatSession
) -> None:
    fake.fail = SessionExpiredError("gone")
    with pytest.raises(ToolError) as caught:
        await call(olat_session, "list_courses")
    assert str(caught.value) == SIGN_IN_AGAIN


@pytest.mark.parametrize(
    "error", [NotFoundError("0 courses match 'x'"), ValueError("0 courses match 'x'")]
)
async def test_olat_errors_become_tool_errors(
    fake: FakeOlat, olat_session: OlatSession, error: Exception
) -> None:
    fake.fail = error
    with pytest.raises(ToolError, match="0 courses match"):
        await call(olat_session, "course_tree", course="x")


async def test_unexpected_errors_are_masked(fake: FakeOlat, olat_session: OlatSession) -> None:
    fake.fail = RuntimeError("secret detail")
    with pytest.raises(ToolError) as caught:
        await call(olat_session, "read_node", course="1", node="2")
    assert "secret detail" not in str(caught.value)


async def test_keep_alive(fake: FakeOlat, olat_session: OlatSession) -> None:
    assert await olat_session.keep_alive() is True
    fake.alive = False
    assert await olat_session.keep_alive() is False
    fake.fail = SessionExpiredError("gone")
    assert await olat_session.keep_alive() is False
