"""list_tools, list_courses, course_tree and read_node over MCP, against the fake site."""

import pytest
from fake_olat import COURSE, FINISHED_COURSE, OTHER_COURSE, PAGE, PROJECT, ROOT, FakeOlat
from fastmcp.exceptions import ToolError

from e2e.conftest import McpClient, call
from olat_mcp.client import node_url

TOOLS = {
    "list_courses",
    "course_tree",
    "read_file",
    "read_node",
    "list_folder",
    "download_file",
    "forum_threads",
    "read_thread",
    "whats_new",
    "deadlines",
    "grades",
    "session_status",
    "changes",
    "search",
    "fetch",
}
ALGORITHMS = "26HS Example Course on Algorithms (L+E)"


async def test_every_tool_is_listed_read_only(mcp: McpClient) -> None:
    listed = await mcp.list_tools()
    assert {t.name for t in listed} == TOOLS
    for tool in listed:
        assert tool.annotations is not None
        assert tool.annotations.read_only_hint is True
        assert tool.annotations.destructive_hint is False


async def test_list_courses(mcp: McpClient) -> None:
    current = await call(mcp, "list_courses")
    assert [c["key"] for c in current] == [COURSE, OTHER_COURSE]
    assert current[0] == {
        "key": COURSE,
        "title": ALGORITHMS,
        "reference": "03VU00TEST01",
        "semester": "HS 2026",
        "url": f"https://lms.uzh.ch/url/RepositoryEntry/{COURSE}",
    }
    every = await call(mcp, "list_courses", include_finished=True)
    assert [(c["key"], c["semester"]) for c in every][2] == (FINISHED_COURSE, "FS 2025")


async def test_list_courses_typed_data(mcp: McpClient) -> None:
    result = await mcp.call_tool("list_courses", {})
    assert [c.key for c in result.data] == [COURSE, OTHER_COURSE]


@pytest.mark.parametrize("course", [COURSE, "Algorithms", "  example algorithms  "])
async def test_course_tree_by_key_or_title(mcp: McpClient, site: FakeOlat, course: str) -> None:
    nodes = await call(mcp, "course_tree", course=course)
    assert [n["id"] for n in nodes] == [ROOT, PAGE, PROJECT, "21", "22", "13", "14"]
    assert [n["type"] for n in nodes][:3] == ["course", "page", "structure"]
    assert nodes[3] == {
        "id": "21",
        "title": nodes[3]["title"],
        "type": "page",
        "depth": nodes[2]["depth"] + 1,
        "parent_id": PROJECT,
        "url": node_url(COURSE, "21"),
    }
    assert ("GET", f"/auth/RepositoryEntry/{COURSE}/CourseNode/{PROJECT}") in site.requests


async def test_read_node_inlines_the_iframe_page(mcp: McpClient) -> None:
    page = await call(mcp, "read_node", course="Algorithms", node=PAGE)
    assert page["title"] == ALGORITHMS
    assert page["markdown"].startswith("Intro\n\n# Welcome")
    assert "(https://lms.uzh.ch/m/0a1b2c3d/slides/intro.pdf)" in page["markdown"]
    assert page["url"] == f"https://lms.uzh.ch/url/RepositoryEntry/{COURSE}/CourseNode/{PAGE}"
    assert set(page) == {"title", "markdown", "url"}


@pytest.mark.parametrize(
    ("course", "message"),
    [
        ("9999", "course 9999 not found or not accessible"),
        ("Quantum Basket Weaving", "0 courses match 'Quantum Basket Weaving'"),
        ("example", "3 courses match 'example'"),
    ],
)
async def test_unknown_course_is_a_helpful_tool_error(
    mcp: McpClient, course: str, message: str
) -> None:
    with pytest.raises(ToolError, match=message):
        await call(mcp, "course_tree", course=course)
