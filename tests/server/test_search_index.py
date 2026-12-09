from __future__ import annotations

import pytest
from stub_client import ANSWERS, COURSE, FakeOlat, call

from olat_mcp.client.courses.parse import TreeNode
from olat_mcp.client.folders.parse import FolderEntry
from olat_mcp.client.parsing.content import NodeContent
from olat_mcp.server import session
from olat_mcp.server.session import OlatSession
from olat_mcp.storage.memory import MemorySessionStore

KEY = COURSE.key
TREE = [
    TreeNode("1", "ATAI", "course", 0, None, has_children=True),
    TreeNode("2", "Materials", "folder", 1, "1", has_children=False),
    TreeNode("3", "Info", "page", 1, "1", has_children=False),
    TreeNode("4", "Q&A", "forum", 1, "1", has_children=False),
]


def _file(name: str, *, folder: bool = False) -> FolderEntry:
    return FolderEntry(name, is_folder=folder, type="", size="", created_by="", download=None)


@pytest.fixture
def olat_session(monkeypatch: pytest.MonkeyPatch) -> OlatSession:
    monkeypatch.setattr(session, "OlatClient", FakeOlat())
    monkeypatch.setitem(ANSWERS, "course_tree", TREE)
    monkeypatch.setitem(ANSWERS, "list_folder", [_file("week 3 sheet.pdf")])
    monkeypatch.setitem(
        ANSWERS, "read_node", NodeContent("Info", "The exam is oral.", [], is_folder=False)
    )
    return OlatSession(MemorySessionStore, min_interval=0)


@pytest.mark.parametrize(
    ("query", "first"),
    [
        ("sheet 3", f"{KEY}/2/file/week 3 sheet.pdf"),
        ("oral exam", f"{KEY}/3"),  # page text
        ("exam?", f"{KEY}/4/thread/0"),  # the stub forum's thread is called "Exam?"
    ],
)
async def test_search_finds_files_pages_and_threads(
    olat_session: OlatSession, query: str, first: str
) -> None:
    hits = (await call(olat_session, "search", query=query))["results"]
    assert hits[0]["id"] == first


async def test_fetch_a_file_and_a_thread(
    olat_session: OlatSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setitem(ANSWERS, "read_file", ("w.txt", b"hello\n\nthere"))
    doc = await call(olat_session, "fetch", id=f"{KEY}/2/file/w.txt")
    assert (doc["title"], doc["text"]) == ("w.txt", "hello\n\nthere")
    assert doc["metadata"] == {
        "course": KEY,
        "node": "2",
        "kind": "file",
        "path": "w.txt",
        "parts": "1",
    }
    thread = await call(olat_session, "fetch", id=f"{KEY}/4/thread/0")
    assert thread["title"] == "Exam?"
    assert thread["text"] == "### Exam?\n\nA, 1.12.2026\n\n> When?"
    assert thread["metadata"]["kind"] == "thread"


async def test_fetch_a_document_node(
    olat_session: OlatSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    menu = [*TREE, TreeNode("5", "Vocab", "document", 1, "1", has_children=False)]
    monkeypatch.setitem(ANSWERS, "course_tree", menu)
    monkeypatch.setitem(ANSWERS, "read_document", ("v.txt", b"casa"))
    doc = await call(olat_session, "fetch", id=f"{KEY}/5")
    assert (doc["title"], doc["text"]) == ("v.txt", "casa")
    assert doc["metadata"] == {"kind": "document", "course": KEY, "node": "5", "parts": "1"}
