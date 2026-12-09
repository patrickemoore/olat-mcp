"""forum_threads, read_thread and whats_new over MCP, against the fake site."""

import pytest
from fake_olat import COURSE, FORUM, FakeOlat
from fastmcp.exceptions import ToolError

from e2e.conftest import McpClient, call

WELCOME = {
    "title": "Welcome to OLAT!",
    "link": "https://lms.uzh.ch/",
    "published": None,
    "text": "",
}
NEW_FILE = {
    "title": "New file in Materials",
    "link": f"https://lms.uzh.ch/url/RepositoryEntry/{COURSE}/CourseNode/13",
    "published": "2026-12-08T10:00:00+00:00",
    "text": "sheet 2.pdf was added",
}


async def test_forum_threads(mcp: McpClient) -> None:
    threads = await call(mcp, "forum_threads", course="Algorithms", node=FORUM)
    assert [(t["index"], t["title"], t["posts"], t["unread"]) for t in threads] == [
        (0, "Exam dates", 2, 2),
        (1, "Study group", 1, 0),
    ]
    assert threads[1]["author"] == "Example, Ada"
    assert set(threads[0]) == {"index", "title", "author", "last_modified", "posts", "unread"}


async def test_read_thread(mcp: McpClient) -> None:
    thread = await call(mcp, "read_thread", course=COURSE, node=FORUM, index=0)
    assert thread["url"].endswith(f"/RepositoryEntry/{COURSE}/CourseNode/{FORUM}/Message/501")
    assert [p["title"] for p in thread["posts"]] == ["Exam dates", "Re: Exam dates"]
    assert thread["posts"][0]["markdown"] == "The exam is on **15 January**."
    other = await call(mcp, "read_thread", course=COURSE, node=FORUM, index=1)
    assert other["posts"][0] == {
        "title": other["posts"][0]["title"],
        "author": "Example, Ada",
        "date": "12/8/2026, 1:36 PM",
        "markdown": other["posts"][0]["markdown"],
    }


async def test_read_thread_out_of_range(mcp: McpClient) -> None:
    with pytest.raises(ToolError):
        await call(mcp, "read_thread", course=COURSE, node=FORUM, index=2)


async def test_whats_new_finds_the_feed_once(mcp: McpClient, site: FakeOlat) -> None:
    assert await call(mcp, "whats_new") == [NEW_FILE, WELCOME]
    assert await call(mcp, "whats_new") == [NEW_FILE, WELCOME]
    assert site.requests.count(("POST", "/auth/7:1:2:2:1/")) == 1


@pytest.mark.parametrize(
    ("since", "expected"),
    [
        ("2026-12-08T10:00:00Z", [NEW_FILE, WELCOME]),
        ("2026-12-08T10:00:01+00:00", [WELCOME]),
        ("2026-12-08T11:00:00+02:00", [NEW_FILE, WELCOME]),
        ("2026-12-09T00:00:00", [WELCOME]),
    ],
)
async def test_whats_new_since(mcp: McpClient, since: str, expected: list[object]) -> None:
    assert await call(mcp, "whats_new", since=since) == expected
