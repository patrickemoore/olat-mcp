"""read_file over MCP, against the fake site."""

import pytest
from fake_olat import COURSE, FOLDER, FakeOlat
from fastmcp.exceptions import ToolError

from e2e.conftest import McpClient, call
from olat_mcp.client import node_url


async def test_read_file_extracts_pdf_text(mcp: McpClient) -> None:
    text = await call(mcp, "read_file", course="Algorithms", node=FOLDER, path="sheet 1.pdf")
    assert text == {
        "name": "sheet 1.pdf",
        "url": node_url(COURSE, FOLDER),
        "part": 1,
        "parts": 1,
        "text": "## Page 1\n\nExercise sheet 1\n\n## Page 2\n\nTask 2: sort the list",
    }


async def test_read_file_in_a_subfolder_is_downloaded_once(mcp: McpClient, site: FakeOlat) -> None:
    for _ in range(2):
        text = await call(mcp, "read_file", course=COURSE, node=FOLDER, path="Slides/intro.pdf")
        assert text["text"] == "## Page 1\n\nIntroduction slides"
    assert site.requests.count(("GET", "/m/dl-intro/")) == 1


async def test_read_file_part_out_of_range(mcp: McpClient) -> None:
    with pytest.raises(ToolError, match="part must be between 1 and 1"):
        await call(mcp, "read_file", course=COURSE, node=FOLDER, path="sheet 1.pdf", part=2)


async def test_read_file_without_download_link(mcp: McpClient) -> None:
    with pytest.raises(ToolError, match=r"no downloadable file 'notes\.txt'"):
        await call(mcp, "read_file", course=COURSE, node=FOLDER, path="notes.txt")
