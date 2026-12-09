from __future__ import annotations

from typing import Any

import pytest

from olat_mcp.client.folders.parse import FolderEntry
from olat_mcp.server.research import walk
from olat_mcp.server.research.ids import DocId, parse_id
from olat_mcp.server.research.render import file_text


def _file(name: str, *, folder: bool = False) -> FolderEntry:
    return FolderEntry(name, is_folder=folder, type="", size="", created_by="", download=None)


def test_file_text_notes_the_rest() -> None:
    assert (
        file_text(["a", "b", "c"], limit=2) == "a\n\nb\n\n(1 more parts: read them with read_file.)"
    )
    assert file_text(["a"]) == "a"


class Tree:
    def __init__(self) -> None:
        self.loaded: list[str] = []

    async def list_folder(self, course: str, node: str, path: str) -> list[FolderEntry]:
        del course, node
        self.loaded.append(path)
        return [_file("a.pdf"), _file("sub", folder=True)]


async def test_walk_stops_at_depth_and_folder_limits(monkeypatch: pytest.MonkeyPatch) -> None:
    olat: Any = Tree()
    found = await walk.files(olat, "1", "2")
    assert found[:2] == ["a.pdf", "sub/a.pdf"]
    assert olat.loaded[-1] == "sub/sub/sub/sub"
    monkeypatch.setattr(walk, "MAX_FOLDERS", 2)
    assert await walk.files(Tree(), "1", "2") == ["a.pdf", "sub/a.pdf"]  # type: ignore[arg-type]


def test_ids_for_files_and_threads() -> None:
    doc = parse_id("42/7/file/Slides/a b.pdf")
    assert doc == DocId("42", "7", "Slides/a b.pdf")
    assert str(doc) == "42/7/file/Slides/a b.pdf"
    assert str(parse_id("42/7/thread/3")) == "42/7/thread/3"
    for bad in ("42/7/file/", "42/7/thread/x", "42/7/file/ x"):
        with pytest.raises(ValueError, match="not a document id"):
            parse_id(bad)
