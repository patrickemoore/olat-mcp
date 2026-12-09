import pytest
from fake_olat import COURSE, FORUM

from e2e.conftest import SiteClient
from olat_mcp.client import NotFoundError


async def test_forum_threads(olat_site: SiteClient) -> None:
    _, client = olat_site
    threads = await client.forum_threads(COURSE, FORUM)
    assert [(t.title, t.author, t.posts, t.unread) for t in threads] == [
        ("Exam dates", "Example, Tutor", 2, 2),
        ("Study group", "Example, Ada", 1, 0),
    ]


async def test_read_thread(olat_site: SiteClient) -> None:
    _, client = olat_site
    first = await client.read_thread(COURSE, FORUM, 0)
    assert first.url.endswith(f"/RepositoryEntry/{COURSE}/CourseNode/{FORUM}/Message/501")
    assert [p.title for p in first.posts] == ["Exam dates", "Re: Exam dates"]
    assert first.posts[0].markdown == "The exam is on **15 January**."
    second = await client.read_thread(COURSE, FORUM, 1)
    assert second.url.endswith("/Message/502")
    assert second.posts[0].author == "Example, Ada"
    assert second.posts[0].date == "12/8/2026, 1:36 PM"
    with pytest.raises(NotFoundError):
        await client.read_thread(COURSE, FORUM, 2)
