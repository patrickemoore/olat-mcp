"""changes over MCP, against the fake site: dated forum threads and first-seen files."""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
from fake_olat import COURSE, FakeOlat
from fastmcp import Client

from e2e.conftest import McpClient, call
from olat_mcp.server.app import build_server
from olat_mcp.server.changes.tracker import TRACKING_SINCE
from olat_mcp.server.session import OlatSession
from olat_mcp.storage.seen import MemorySeenStore

if TYPE_CHECKING:
    from collections.abc import AsyncIterator

    from olat_mcp.storage.memory import MemorySessionStore

LONG_AGO = "2026-01-01T00:00:00+00:00"


@pytest.fixture
def seen() -> MemorySeenStore:
    return MemorySeenStore()


@pytest.fixture
async def tracked(
    site: FakeOlat,  # noqa: ARG001 - routes all HTTP to the fake site
    site_store: MemorySessionStore,
    seen: MemorySeenStore,
) -> AsyncIterator[McpClient]:
    session = OlatSession(lambda: site_store, min_interval=0)
    async with Client(build_server(session, seen=seen)) as client:
        yield client


async def test_first_call_lists_dated_forum_threads(
    tracked: McpClient, seen: MemorySeenStore
) -> None:
    result = await call(tracked, "changes", since="2026-12-01T00:00:00Z")
    assert result["tracking_since"] == seen.load()[TRACKING_SINCE]
    assert {c["kind"] for c in result["changes"]} == {"forum thread"}
    assert result["changes"][0]["title"] == "Exam dates"
    assert result["changes"][0]["changed"].startswith("2026-12-")


async def test_files_and_pages_seen_after_tracking_began(
    tracked: McpClient, seen: MemorySeenStore
) -> None:
    seen.save({TRACKING_SINCE: LONG_AGO})
    found = (await call(tracked, "changes", course=COURSE))["changes"]
    kinds = {(c["kind"], c["title"]) for c in found}
    assert ("file", "sheet 1.pdf") in kinds
    assert ("page", "Materials") in kinds
    files = [c for c in found if c["kind"] == "file"]
    assert any("Slides" in c["where"] for c in files)


async def test_since_filters(tracked: McpClient) -> None:
    assert (await call(tracked, "changes", since="2099-01-01T00:00:00"))["changes"] == []


async def test_nothing_new_on_the_second_call(tracked: McpClient, seen: MemorySeenStore) -> None:
    await call(tracked, "changes")
    again = await call(tracked, "changes")
    assert again["tracking_since"] == seen.load()[TRACKING_SINCE]
    assert {c["kind"] for c in again["changes"]} <= {"forum thread"}
