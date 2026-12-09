"""The stored OLAT session as seen through the MCP server: refresh and expiry."""

import pytest
from fake_olat import COURSE, FOLDER, FORUM, PAGE, FakeOlat
from fastmcp.exceptions import ToolError

from e2e.conftest import McpClient, call
from olat_mcp.storage.memory import MemorySessionStore

CALLS: list[tuple[str, dict[str, object]]] = [
    ("list_courses", {}),
    ("course_tree", {"course": COURSE}),
    ("course_tree", {"course": "Algorithms"}),
    ("read_node", {"course": COURSE, "node": PAGE}),
    ("list_folder", {"course": COURSE, "node": FOLDER}),
    ("download_file", {"course": COURSE, "node": FOLDER, "path": "sheet 1.pdf"}),
    ("forum_threads", {"course": COURSE, "node": FORUM}),
    ("read_thread", {"course": COURSE, "node": FORUM, "index": 0}),
    ("whats_new", {}),
    ("deadlines", {}),
    ("grades", {"course": "Algorithms"}),
    ("changes", {}),
]


def session_cookies(store: MemorySessionStore) -> list[tuple[str, str]]:
    state = store.load()
    assert state is not None
    return [(c.name, c.value) for c in state.cookies]


@pytest.mark.parametrize(("tool", "args"), CALLS)
async def test_refreshed_cookie_is_saved_back(
    mcp: McpClient, site_store: MemorySessionStore, tool: str, args: dict[str, object]
) -> None:
    assert session_cookies(site_store) == [("JSESSIONID", "test-session")]
    await call(mcp, tool, **args)
    assert session_cookies(site_store) == [("JSESSIONID", "test-session-2")]


@pytest.mark.parametrize(("tool", "args"), CALLS)
async def test_expired_session_asks_for_login(
    mcp: McpClient, site: FakeOlat, tool: str, args: dict[str, object]
) -> None:
    site.expire()
    with pytest.raises(ToolError, match="olat-mcp login"):
        await call(mcp, tool, **args)


async def test_session_expiring_between_calls(mcp: McpClient, site: FakeOlat) -> None:
    assert await call(mcp, "forum_threads", course=COURSE, node=FORUM)
    site.expire()
    with pytest.raises(ToolError, match="olat-mcp login"):
        await call(mcp, "read_thread", course=COURSE, node=FORUM, index=0)
