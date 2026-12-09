from __future__ import annotations

import pytest
from fastmcp.exceptions import ToolError
from stub_client import ANSWERS, COURSE, FakeOlat, call

from olat_mcp.client.parsing.content import NodeContent
from olat_mcp.server import session
from olat_mcp.server.session import OlatSession
from olat_mcp.storage.memory import MemorySessionStore

KEY = COURSE.key
COURSE_URL = f"https://lms.uzh.ch/url/RepositoryEntry/{KEY}"


@pytest.fixture
def fake(monkeypatch: pytest.MonkeyPatch) -> FakeOlat:
    olat = FakeOlat()
    monkeypatch.setattr(session, "OlatClient", olat)
    return olat


@pytest.fixture
def olat_session() -> OlatSession:
    return OlatSession(MemorySessionStore, min_interval=0)


async def test_search_ranks_by_matching_words(fake: FakeOlat, olat_session: OlatSession) -> None:
    found = await call(olat_session, "search", query="ATAI materials")
    hits = found["results"]
    assert hits[0] == {
        "id": f"{KEY}/2",
        "title": "Materials (Advanced Topics in AI)",
        "url": f"{COURSE_URL}/CourseNode/2",
    }
    assert [h["id"] for h in hits] == [f"{KEY}/2", KEY]  # the root node is the course
    assert [c[0] for c in fake.calls] == ["list_courses", "course_tree"]


async def test_search_without_real_words_asks_olat_nothing(
    fake: FakeOlat, olat_session: OlatSession
) -> None:
    assert await call(olat_session, "search", query="what is the") == {"results": []}
    assert await call(olat_session, "search", query="nothing-like-this") == {"results": []}
    assert [c[0] for c in fake.calls] == ["list_courses", "course_tree"]


async def test_fetch_a_course_returns_its_menu(fake: FakeOlat, olat_session: OlatSession) -> None:
    doc = await call(olat_session, "fetch", id=KEY)
    assert doc["title"] == "ATAI"
    assert doc["url"] == COURSE_URL
    assert doc["text"] == "- ATAI (course, node 1)\n  - Materials (folder, node 2)"
    assert doc["metadata"] == {"kind": "course", "course": KEY}
    assert fake.calls == [("course_tree", (KEY,))]


async def test_fetch_a_page(fake: FakeOlat, olat_session: OlatSession) -> None:
    doc = await call(olat_session, "fetch", id=f"{KEY}/2")
    assert doc == {
        "id": f"{KEY}/2",
        "title": "Materials (ATAI)",
        "text": "# Welcome",
        "url": f"{COURSE_URL}/CourseNode/2",
        "metadata": {"kind": "node", "course": KEY, "node": "2"},
    }
    assert [c[0] for c in fake.calls] == ["read_node", "course_tree"]
    unlisted = await call(olat_session, "fetch", id=f"{KEY}/99")
    assert unlisted["title"] == "Welcome"  # not in the menu: the page's own title


async def test_fetch_a_folder_lists_its_files(
    fake: FakeOlat, olat_session: OlatSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setitem(ANSWERS, "read_node", NodeContent("Materials", "", [], is_folder=True))
    doc = await call(olat_session, "fetch", id=f"{KEY}/2")
    assert doc["text"] == "## Files\n\n- Slides/\n- a.pdf (PDF, 1 MB)"
    assert [c[0] for c in fake.calls] == ["read_node", "course_tree", "list_folder"]


@pytest.mark.usefixtures("fake")
async def test_fetch_refuses_ids_search_never_gave(olat_session: OlatSession) -> None:
    with pytest.raises(ToolError, match="not a document id"):
        await call(olat_session, "fetch", id="../../admin")
