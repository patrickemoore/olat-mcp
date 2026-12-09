from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
from fastmcp import Client
from stub_client import COURSE, FakeOlat, call

from olat_mcp.server import session
from olat_mcp.server.app import build_server
from olat_mcp.server.session import OlatSession
from olat_mcp.storage.memory import MemorySessionStore

if TYPE_CHECKING:
    from pathlib import Path

NODE_URL = "https://lms.uzh.ch/url/RepositoryEntry/42/CourseNode/7"


@pytest.fixture
def fake(monkeypatch: pytest.MonkeyPatch) -> FakeOlat:
    olat = FakeOlat()
    monkeypatch.setattr(session, "OlatClient", olat)
    return olat


@pytest.fixture
def olat_session() -> OlatSession:
    return OlatSession(MemorySessionStore, min_interval=0)


async def test_list_courses(fake: FakeOlat, olat_session: OlatSession) -> None:
    result = await call(olat_session, "list_courses", include_finished=True)
    assert result["result"][0]["url"] == f"https://lms.uzh.ch/url/RepositoryEntry/{COURSE.key}"
    assert result["result"][0]["semester"] == "HS26"
    assert fake.calls == [("list_courses", (True,))]


async def test_course_by_title_is_looked_up(fake: FakeOlat, olat_session: OlatSession) -> None:
    result = await call(olat_session, "course_tree", course="ATAI")
    assert [n["title"] for n in result["result"]] == ["ATAI", "Materials"]
    assert result["result"][1]["url"].endswith(f"/{COURSE.key}/CourseNode/2")
    assert fake.calls == [("find_course", ("ATAI",)), ("course_tree", (COURSE.key,))]


async def test_course_key_is_used_directly(fake: FakeOlat, olat_session: OlatSession) -> None:
    result = await call(olat_session, "read_node", course=" 42 ", node="7")
    assert result == {"title": "Welcome", "markdown": "# Welcome", "url": NODE_URL}
    assert fake.calls == [("read_node", ("42", "7"))]


async def test_list_folder(fake: FakeOlat, olat_session: OlatSession) -> None:
    result = await call(olat_session, "list_folder", course="42", node="7", path="Slides")
    assert (result["path"], result["url"]) == ("Slides", NODE_URL)
    assert [e["name"] for e in result["entries"]] == ["Slides", "a.pdf"]
    assert "download" not in result["entries"][1]
    assert fake.calls == [("list_folder", ("42", "7", "Slides"))]


async def test_download_file(fake: FakeOlat, olat_session: OlatSession, tmp_path: Path) -> None:
    async with Client(build_server(olat_session, download_dir=tmp_path)) as client:
        result = await client.call_tool(
            "download_file", {"course": "42", "node": "7", "path": "a.pdf"}
        )
    assert result.data == str(tmp_path / "42" / "7" / "a.pdf")
    assert (tmp_path / "42" / "7" / "a.pdf").read_bytes() == b"%PDF"
    assert fake.calls == [("download", ("42", "7", "a.pdf"))]


async def test_forum(fake: FakeOlat, olat_session: OlatSession) -> None:
    threads = await call(olat_session, "forum_threads", course="42", node="9")
    assert threads["result"][0]["title"] == "Exam?"
    assert (threads["result"][0]["posts"], threads["result"][0]["unread"]) == (3, 1)
    thread = await call(olat_session, "read_thread", course="42", node="9", index=0)
    assert thread["posts"][0]["markdown"] == "When?"
    assert fake.calls[-1] == ("read_thread", ("42", "9", 0))


async def test_whats_new_filters_and_remembers_the_feed(fake: FakeOlat) -> None:
    olat_session = OlatSession(MemorySessionStore, min_interval=0)
    everything = await call(olat_session, "whats_new")
    assert [i["title"] for i in everything["result"]] == ["old", "new", "undated"]
    recent = await call(olat_session, "whats_new", since="2026-12-01T00:00:00")
    assert [i["title"] for i in recent["result"]] == ["new", "undated"]
    assert recent["result"][0]["published"] == "2026-12-08T00:00:00+00:00"
    assert [c[0] for c in fake.calls].count("find_news_feed_url") == 2
