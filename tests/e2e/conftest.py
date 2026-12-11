"""Fixtures that put the real OlatClient in front of the fake lms.uzh.ch."""

from __future__ import annotations

from pathlib import Path
from typing import TYPE_CHECKING, Any

import pytest
import respx
from fake_olat import BASE, SESSION_COOKIE, FakeOlat
from fastmcp import Client
from fastmcp.client.transports import FastMCPTransport

from olat_mcp.client import Cookie, OlatClient, SessionState
from olat_mcp.server.app import build_server
from olat_mcp.server.session import OlatSession
from olat_mcp.storage.memory import MemorySessionStore

if TYPE_CHECKING:
    from collections.abc import AsyncIterator, Iterator

type SiteClient = tuple[FakeOlat, OlatClient]
type McpClient = Client[FastMCPTransport]


@pytest.fixture
def site_store() -> MemorySessionStore:
    """A signed-in session for the fake account."""
    return MemorySessionStore(SessionState([Cookie("JSESSIONID", SESSION_COOKIE)], window_id="77"))


@pytest.fixture
def site() -> Iterator[FakeOlat]:
    """The fake site, intercepting all HTTP to lms.uzh.ch; fails the test on odd requests."""
    with respx.mock(base_url=BASE, assert_all_called=False) as router:
        fake = FakeOlat(router)
        yield fake
    assert fake.unexpected == []


@pytest.fixture
async def olat_site(site: FakeOlat, site_store: MemorySessionStore) -> AsyncIterator[SiteClient]:
    """The fake site and a client signed in to it."""
    async with OlatClient(site_store, min_interval=0) as client:
        yield site, client


@pytest.fixture
async def mcp(
    site: FakeOlat,  # noqa: ARG001 - routes all HTTP to the fake site
    site_store: MemorySessionStore,
    tmp_path: Path,
) -> AsyncIterator[McpClient]:
    """An MCP client talking in memory to the real server, which uses the fake site."""
    session = OlatSession(lambda: site_store, min_interval=0)
    async with Client(build_server(session, download_dir=tmp_path / "downloads")) as client:
        yield client


async def call(client: McpClient, tool: str, **args: object) -> Any:  # noqa: ANN401 - JSON
    """Call ``tool`` over MCP and return its structured result, unwrapped from ``result``."""
    structured = (await client.call_tool(tool, args)).structured_content
    assert structured is not None
    return structured["result"] if set(structured) == {"result"} else structured


def pytest_collection_modifyitems(items: list[pytest.Item]) -> None:
    """Mark every test under tests/e2e as ``e2e``."""
    here = Path(__file__).parent
    for item in items:
        if here in item.path.parents:
            item.add_marker(pytest.mark.e2e)
