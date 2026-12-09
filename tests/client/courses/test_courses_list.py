import httpx
import pytest
from helpers import Mocked, commands, fixture

from olat_mcp.client import NotFoundError, OlatClient, OlatError, SessionExpiredError
from olat_mcp.storage.memory import MemorySessionStore

FINISHED = (
    '<div class="o_repo_entry_list_item"><h3><a href="/auth/RepositoryEntry/999">Old</a>'
    '</h3></div><div class="o_repo_entry_list_item"><h3>'
    '<a href="/auth/RepositoryEntry/1001">Dup</a></h3></div>'
)


def test_needs_a_session() -> None:
    with pytest.raises(SessionExpiredError):
        OlatClient(MemorySessionStore())


async def test_follows_reload_and_keeps_cookies(olat: Mocked, store: MemorySessionStore) -> None:
    client, router = olat
    route = router.get("/auth/MyCoursesSite/0").mock(
        side_effect=[
            httpx.Response(302, headers={"location": "/auth/MyCoursesSite/0"}),
            httpx.Response(200, text=fixture("reload.html")),
            httpx.Response(200, text=fixture("courses.html"), headers={"set-cookie": "n=v"}),
        ]
    )
    assert [c.key for c in await client.list_courses()] == ["1001", "1002"]
    request = route.calls[0].request
    assert request.url.params["oow"] == "77"
    assert "JSESSIONID=abc" in request.headers["cookie"]
    assert "olat-mcp" in request.headers["user-agent"]
    await client.aclose()
    saved = store.load()
    assert saved is not None
    assert {c.name for c in saved.cookies} == {"JSESSIONID", "n"}


async def test_finished_courses(olat: Mocked) -> None:
    client, router = olat
    router.get("/auth/MyCoursesSite/0").respond(text=fixture("courses.html"))
    post = router.post("/auth/1%3A2%3A3%3Aofo_100%3Afid/").mock(return_value=commands(FINISHED))
    courses = await client.list_courses(include_finished=True)
    assert [c.key for c in courses] == ["1001", "1002", "999"]
    body = post.calls[0].request.content.decode()
    assert "tab=Closed" in body
    assert "_csrf=csrf-courses" in body


async def test_find_course(olat: Mocked) -> None:
    client, router = olat
    router.get("/auth/MyCoursesSite/0").respond(text=fixture("courses.html"))
    router.post("/auth/1%3A2%3A3%3Aofo_100%3Afid/").mock(return_value=commands())
    assert (await client.find_course("algorithms example")).key == "1001"
    assert (await client.find_course("1002")).key == "1002"
    with pytest.raises(NotFoundError, match="2 courses"):
        await client.find_course("26HS")


async def test_missing_tab(olat: Mocked) -> None:
    client, router = olat
    router.get("/auth/MyCoursesSite/0").respond(text="<html><body></body></html>")
    with pytest.raises(OlatError, match="tab"):
        await client.list_courses(include_finished=True)


async def test_keep_alive(olat: Mocked) -> None:
    client, router = olat
    route = router.get("/auth/MyCoursesSite/0").respond(text=fixture("courses.html"))
    assert await client.keep_alive()
    route.respond(text=fixture("signed_out.html"))
    assert not await client.keep_alive()
