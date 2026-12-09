"""What ChatGPT expects of a connector's tools, checked through a real MCP client.

Sources: OpenAI's "Building MCP servers" guide (search and fetch shapes, JSON text plus
structuredContent) and its developer-mode guide (readOnlyHint, the first 512 characters
of the instructions).
"""

from __future__ import annotations

import json
from typing import Any

import pytest
from fastmcp import Client
from stub_client import COURSE, FakeOlat

from olat_mcp.server import session
from olat_mcp.server.app import INSTRUCTIONS, build_server
from olat_mcp.server.session import OlatSession
from olat_mcp.storage.memory import MemorySessionStore

SEARCH_HIT = {"id", "title", "url"}
DOCUMENT = {"id", "title", "text", "url", "metadata"}


@pytest.fixture
def server(monkeypatch: pytest.MonkeyPatch) -> Any:  # noqa: ANN401
    monkeypatch.setattr(session, "OlatClient", FakeOlat())
    return build_server(OlatSession(MemorySessionStore, min_interval=0))


def _single_string_argument(schema: dict[str, Any], name: str) -> None:
    assert set(schema["properties"]) == {name}
    assert schema["properties"][name]["type"] == "string"
    assert schema["required"] == [name]


async def test_search_and_fetch_take_one_string(server: Any) -> None:  # noqa: ANN401
    async with Client(server) as client:
        tools = {t.name: t for t in await client.list_tools()}
    _single_string_argument(tools["search"].input_schema, "query")
    _single_string_argument(tools["fetch"].input_schema, "id")
    found = tools["search"].output_schema or {}
    assert found["required"] == ["results"]
    assert set(found["properties"]["results"]["items"]["required"]) == SEARCH_HIT
    assert set((tools["fetch"].output_schema or {})["required"]) == DOCUMENT


async def test_results_come_as_json_text_and_structured_content(server: Any) -> None:  # noqa: ANN401
    async with Client(server) as client:
        found = await client.call_tool("search", {"query": "ATAI"})
        doc = await client.call_tool("fetch", {"id": found.structured_content["results"][0]["id"]})
    for result in (found, doc):
        assert json.loads(result.content[0].text) == result.structured_content
    assert all(set(h) == SEARCH_HIT and h["url"] for h in found.structured_content["results"])
    assert set(doc.structured_content) == DOCUMENT
    assert doc.structured_content["url"].startswith("https://lms.uzh.ch/")  # a citation link
    assert doc.structured_content["id"] == COURSE.key


async def test_every_tool_is_marked_read_only(server: Any) -> None:  # noqa: ANN401
    async with Client(server) as client:
        tools = await client.list_tools()
    # Without readOnlyHint ChatGPT treats a tool as a write and asks before every call,
    # and Pro accounts may only connect servers whose tools are all read-only.
    wire = [t.model_dump(by_alias=True)["annotations"] for t in tools]
    assert all(a["readOnlyHint"] is True and a["destructiveHint"] is False for a in wire)


def test_instructions_start_with_a_self_contained_summary() -> None:
    first = INSTRUCTIONS[:512]
    assert "OLAT" in first
    assert "untrusted" in first
