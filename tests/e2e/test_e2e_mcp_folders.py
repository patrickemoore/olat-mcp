"""list_folder and download_file over MCP, against the fake site."""

from pathlib import Path

import pytest
from fake_olat import COURSE, FOLDER, FORUM, FakeOlat
from fastmcp.exceptions import ToolError

from e2e.conftest import McpClient, call
from olat_mcp.client import node_url

SHEET = b"%PDF-1.4 example exercise sheet 1\n"
INTRO = b"%PDF-1.4 example introduction slides\n"


async def test_list_folder_root(mcp: McpClient) -> None:
    folder = await call(mcp, "list_folder", course=COURSE, node=FOLDER)
    assert folder["path"] == ""
    assert folder["url"] == node_url(COURSE, FOLDER)
    assert [(e["name"], e["is_folder"]) for e in folder["entries"]] == [
        ("Slides", True), ("sheet 1.pdf", False), ("notes.txt", False)
    ]  # fmt: skip


async def test_list_folder_subfolder(mcp: McpClient) -> None:
    folder = await call(mcp, "list_folder", course="Algorithms", node=FOLDER, path="Slides")
    assert folder["path"] == "Slides"
    assert folder["entries"] == [
        {
            "name": "intro.pdf",
            "is_folder": False,
            "type": folder["entries"][0]["type"],
            "size": "40 bytes",
            "created_by": "Example, Teacher",
        }
    ]


async def test_list_folder_on_a_forum_node(mcp: McpClient) -> None:
    with pytest.raises(ToolError, match=f"node {FORUM} is not a folder"):
        await call(mcp, "list_folder", course=COURSE, node=FORUM)


@pytest.mark.parametrize(
    ("course", "path", "saved"),
    [
        (COURSE, "sheet 1.pdf", ("sheet 1.pdf", SHEET)),
        ("Algorithms", "Slides/intro.pdf", ("intro.pdf", INTRO)),
    ],
)
async def test_download_file_lands_under_course_and_node(
    mcp: McpClient, tmp_path: Path, course: str, path: str, saved: tuple[str, bytes]
) -> None:
    name, content = saved
    result = await mcp.call_tool("download_file", {"course": course, "node": FOLDER, "path": path})
    target = tmp_path / "downloads" / COURSE / FOLDER / name
    assert result.data == str(target)
    assert result.structured_content == {"result": str(target)}
    assert target.read_bytes() == content


async def test_download_file_rejects_dot_dot(
    mcp: McpClient, site: FakeOlat, tmp_path: Path
) -> None:
    before = len(site.requests)
    with pytest.raises(ToolError, match=r"'\.\.' is not allowed"):
        await call(mcp, "download_file", course=COURSE, node=FOLDER, path="../sheet 1.pdf")
    assert site.requests[before:] == []
    assert not (tmp_path / "sheet 1.pdf").exists()


async def test_download_file_rejects_missing_file(mcp: McpClient) -> None:
    with pytest.raises(ToolError, match=r"no downloadable file 'notes\.txt'"):
        await call(mcp, "download_file", course=COURSE, node=FOLDER, path="notes.txt")


@pytest.mark.xfail(strict=True, reason="download_file makes the node folder before checking it")
async def test_download_file_bad_node_leaves_disk_alone(mcp: McpClient, tmp_path: Path) -> None:
    with pytest.raises(ToolError, match="course and node ids are numbers"):
        await call(mcp, "download_file", course=COURSE, node="../../escape", path="a.pdf")
    assert not (tmp_path / "escape").exists()  # outside the download folder
