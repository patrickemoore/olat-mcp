"""deadlines, grades and session_status over MCP, against the fake site."""

from fake_olat import COURSE, TASK, FakeOlat

from e2e.conftest import McpClient, call
from olat_mcp.client import node_url

ALGORITHMS = "26HS Example Course on Algorithms (L+E)"
TASK_URL = node_url(COURSE, TASK)
SUBMISSION = {
    "course": ALGORITHMS,
    "item": "Submission",
    "step": "Task submission",
    "status": "Open",
    "due": "2099-01-15T14:00:00+01:00",
    "due_text": "1 day | Ends at Thursday, 1/15/2099, 2:00 PM",
    "note": "Extended submission",
    "url": TASK_URL,
}


async def test_deadlines_across_courses(mcp: McpClient, site: FakeOlat) -> None:
    assert await call(mcp, "deadlines") == [SUBMISSION]
    assert ("GET", f"/auth/RepositoryEntry/{COURSE}/CourseNode/{TASK}") in site.requests


async def test_deadlines_including_past(mcp: McpClient) -> None:
    found = await call(mcp, "deadlines", course="Algorithms", include_past=True)
    assert [(d["step"], d["due"]) for d in found] == [
        ("Task assignment", "2020-11-13T23:59:00+01:00"),
        ("Task submission", "2099-01-15T14:00:00+01:00"),
    ]


async def test_course_without_tasks(mcp: McpClient) -> None:
    assert await call(mcp, "deadlines", course="Example Studies") == []
    assert await call(mcp, "grades", course="Example Studies") == []


async def test_grades(mcp: McpClient) -> None:
    assert await call(mcp, "grades") == [
        {
            "course": ALGORITHMS,
            "item": "Submission",
            "status": "Assessed",
            "fields": {"Success status": "Passed", "Attempts": "2"},
            "comment": "- Clear write-up\n- Tests pass\nGrade: 5.5",
            "url": TASK_URL,
        }
    ]


async def test_session_status(mcp: McpClient, site: FakeOlat) -> None:
    status = await call(mcp, "session_status")
    assert status["signed_in"] is True
    assert status["signed_in_at"] is None
    site.expire()
    status = await call(mcp, "session_status")
    assert status["signed_in"] is False
    assert "olat-mcp login" in status["message"]
