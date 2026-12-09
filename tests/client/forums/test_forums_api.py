import pytest
from helpers import BASE, Mocked, commands, course_page, fixture

from olat_mcp.client import NotFoundError


async def test_forum(olat: Mocked) -> None:
    client, router = olat
    router.get("/auth/RepositoryEntry/1001/CourseNode/14").respond(
        text=course_page(fixture("forum.html"))
    )
    message = f"{BASE}/auth/RepositoryEntry/1001/Message/5"
    router.post("/auth/1%3A2%3A5%3Aofo_300%3Afid/").mock(
        return_value=commands(fixture("thread.html"), businessPath=message)
    )
    threads = await client.forum_threads("1001", "14")
    assert [t.title for t in threads] == ["Exam dates", "Locked thread"]
    thread = await client.read_thread("1001", "14", 0)
    assert thread.url == message
    assert [p.author for p in thread.posts] == ["Example, Tutor", "Example, Student"]
    for index in (1, 2, -1):
        with pytest.raises(NotFoundError):
            await client.read_thread("1001", "14", index)
