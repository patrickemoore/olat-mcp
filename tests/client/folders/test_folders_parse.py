import pytest
from helpers import course_page, fixture

from olat_mcp.client.events import FormEvent
from olat_mcp.client.folders.api import folder_path
from olat_mcp.client.folders.parse import parse_folder
from olat_mcp.client.parsing.content import parse_node_content


def test_folder() -> None:
    entries = parse_folder(fixture("folder.html"))
    assert [(e.name, e.is_folder, e.type, e.size, e.created_by) for e in entries] == [
        ("Slides", True, "Folder", "3 Element(s)", ""),
        ("sheet 1.pdf", False, "pdf", "1.2 MB", "Example, Teacher"),
        ("notes.txt", False, "txt", "2 KB", "Example, Teacher"),
    ]
    assert entries[1].download == FormEvent("ofo_200", "o_fi201", "2", {"download": "1"})
    assert entries[2].download is None
    assert parse_node_content(course_page(fixture("folder.html")), "https://x/").is_folder


def test_no_folder() -> None:
    assert parse_folder("<p>nothing</p>") == []


def test_folder_path() -> None:
    assert folder_path("") == ""
    assert folder_path("/Slides/./week 1/") == "/path%3D~~Slides~~week%201/0"
    with pytest.raises(ValueError, match=r"\.\."):
        folder_path("Slides/../secret")
