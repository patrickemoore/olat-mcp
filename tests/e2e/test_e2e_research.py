"""search and fetch, the ChatGPT deep research pair, through MCP against the fake site."""

from typing import Any

from fake_olat import COURSE, FOLDER, PAGE, FakeOlat
from fastmcp import Client

from olat_mcp.server.app import build_server
from olat_mcp.server.session import OlatSession
from olat_mcp.storage.memory import MemorySessionStore


async def _call(store: MemorySessionStore, *calls: tuple[str, dict[str, str]]) -> list[Any]:
    server = build_server(OlatSession(lambda: store, min_interval=0))
    async with Client(server) as client:
        return [(await client.call_tool(name, args)).structured_content for name, args in calls]


async def test_search_then_fetch(site: FakeOlat, site_store: MemorySessionStore) -> None:
    found, again, folder, page = await _call(
        site_store,
        ("search", {"query": "Which algorithms materials?"}),
        ("search", {"query": "algorithms forum"}),
        ("fetch", {"id": f"{COURSE}/{FOLDER}"}),
        ("fetch", {"id": f"{COURSE}/{PAGE}"}),
    )
    assert [h["id"] for h in found["results"]] == [f"{COURSE}/{FOLDER}", COURSE]
    assert found["results"][0]["url"].endswith(f"/RepositoryEntry/{COURSE}/CourseNode/{FOLDER}")
    assert again["results"][0]["title"] == "Forum (26HS Example Course on Algorithms (L+E))"
    # Menus are kept between calls: each course menu was loaded once for all four calls.
    assert site.requests.count(("GET", f"/auth/RepositoryEntry/{COURSE}")) == 1
    assert folder["text"].startswith("## Files\n\n- Slides/\n- sheet 1.pdf (pdf, 1.2 MB)")
    assert page["title"] == "Course Information (26HS Example Course on Algorithms (L+E))"
    assert "This course covers **graphs**" in page["text"]
