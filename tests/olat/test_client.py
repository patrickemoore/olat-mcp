from __future__ import annotations

import json
from typing import TYPE_CHECKING

import httpx
import pytest
import respx
from conftest import course_page, fixture

from olat_mcp.olat.client import OlatClient, folder_path, node_url
from olat_mcp.olat.errors import (
    NotFoundError,
    OlatError,
    ReadOnlyViolationError,
    SessionExpiredError,
)
from olat_mcp.olat.session import Cookie, MemorySessionStore, SessionState

if TYPE_CHECKING:
    from collections.abc import AsyncIterator
    from pathlib import Path

BASE = "https://lms.uzh.ch"
RSS = f"{BASE}/rss/personal/someone/token123/olat.rss"


def commands(html: str = "", *, redirect: str | None = None, **extra: str) -> httpx.Response:
    cmds: list[dict[str, object]] = [{"cmd": 2, "cda": {"cps": [{"hfrag": html}, {}]}}]
    if redirect:
        cmds.append({"cmd": 5, "cda": {"rurl": redirect}})
    return httpx.Response(200, text=json.dumps({"cmds": cmds, **extra}))


@pytest.fixture
def store() -> MemorySessionStore:
    return MemorySessionStore(SessionState([Cookie("JSESSIONID", "abc")], window_id="77"))


@pytest.fixture
async def olat(store: MemorySessionStore) -> AsyncIterator[tuple[OlatClient, respx.MockRouter]]:
    with respx.mock(base_url=BASE, assert_all_called=False) as router:
        async with OlatClient(store, min_interval=0) as client:
            yield client, router


def test_needs_a_session() -> None:
    with pytest.raises(SessionExpiredError):
        OlatClient(MemorySessionStore())


def test_helpers() -> None:
    assert node_url("1", "2") == f"{BASE}/url/RepositoryEntry/1/CourseNode/2"
    assert folder_path("") == ""
    assert folder_path("/Slides/./week 1/") == "/path%3D~~Slides~~week%201/0"
    with pytest.raises(ValueError, match=r"\.\."):
        folder_path("Slides/../secret")


async def test_courses_follow_reload_and_send_cookie(
    olat: tuple[OlatClient, respx.MockRouter], store: MemorySessionStore
) -> None:
    client, router = olat
    route = router.get("/auth/MyCoursesSite/0").mock(
        side_effect=[
            httpx.Response(302, headers={"location": "/auth/MyCoursesSite/0"}),
            httpx.Response(200, text=fixture("reload.html")),
            httpx.Response(200, text=fixture("courses.html"), headers={"set-cookie": "n=v"}),
        ]
    )
    courses = await client.list_courses()
    assert [c.key for c in courses] == ["1001", "1002"]
    assert route.calls[0].request.url.params["oow"] == "77"
    assert "JSESSIONID=abc" in route.calls[0].request.headers["cookie"]
    assert "olat-mcp" in route.calls[0].request.headers["user-agent"]
    await client.aclose()
    saved = store.load()
    assert saved is not None
    assert {c.name for c in saved.cookies} == {"JSESSIONID", "n"}


async def test_finished_courses(olat: tuple[OlatClient, respx.MockRouter]) -> None:
    client, router = olat
    router.get("/auth/MyCoursesSite/0").respond(text=fixture("courses.html"))
    finished = (
        '<div class="o_repo_entry_list_item"><h3><a href="/auth/RepositoryEntry/999">Old</a>'
        '</h3></div><div class="o_repo_entry_list_item"><h3>'
        '<a href="/auth/RepositoryEntry/1001">Dup</a></h3></div>'
    )
    post = router.post("/auth/1%3A2%3A3%3Aofo_100%3Afid/").mock(return_value=commands(finished))
    courses = await client.list_courses(include_finished=True)
    assert [c.key for c in courses] == ["1001", "1002", "999"]
    body = post.calls[0].request.content.decode()
    assert "tab=Closed" in body
    assert "_csrf=csrf-courses" in body
    assert post.calls[0].request.headers["x-requested-with"] == "XMLHttpRequest"


async def test_find_course(olat: tuple[OlatClient, respx.MockRouter]) -> None:
    client, router = olat
    router.get("/auth/MyCoursesSite/0").respond(text=fixture("courses.html"))
    router.post("/auth/1%3A2%3A3%3Aofo_100%3Afid/").mock(return_value=commands())
    assert (await client.find_course("algorithms example")).key == "1001"
    assert (await client.find_course("1002")).key == "1002"
    with pytest.raises(NotFoundError, match="2 courses"):
        await client.find_course("26HS")


async def test_missing_tab(olat: tuple[OlatClient, respx.MockRouter]) -> None:
    client, router = olat
    router.get("/auth/MyCoursesSite/0").respond(text="<html><body></body></html>")
    with pytest.raises(OlatError, match="tab"):
        await client.list_courses(include_finished=True)


async def test_course_tree_expands_collapsed_nodes(
    olat: tuple[OlatClient, respx.MockRouter],
) -> None:
    client, router = olat
    router.get("/auth/RepositoryEntry/1001").respond(text=course_page())
    router.get("/auth/RepositoryEntry/1001/CourseNode/12").respond(text=course_page(expanded=True))
    nodes = await client.course_tree("1001")
    assert [n.id for n in nodes] == ["10", "11", "12", "21", "22", "13", "14"]


async def test_course_tree_not_found(olat: tuple[OlatClient, respx.MockRouter]) -> None:
    client, router = olat
    router.get("/auth/RepositoryEntry/5").respond(text="<html><body>no</body></html>")
    with pytest.raises(NotFoundError):
        await client.course_tree("5")


async def test_read_node_inlines_single_page(olat: tuple[OlatClient, respx.MockRouter]) -> None:
    client, router = olat
    router.get("/auth/RepositoryEntry/1001/CourseNode/11").respond(
        text=course_page(
            "<p>Intro</p><iframe src='/m/abc/page.html'></iframe>"
            "<iframe src='/m/abc/file.pdf'></iframe><iframe src='https://video.example/x'></iframe>"
        )
    )
    router.get("/m/abc/page.html").respond(
        text=fixture("page.html"), headers={"content-type": "text/html"}
    )
    router.get("/m/abc/file.pdf").respond(content=b"%PDF", headers={"content-type": "x/pdf"})
    content = await client.read_node("1001", "11")
    assert content.markdown.startswith("Intro\n\n# Welcome")
    assert "(https://lms.uzh.ch/m/abc/slides/intro.pdf)" in content.markdown


async def test_ids_must_be_numbers(olat: tuple[OlatClient, respx.MockRouter]) -> None:
    client, _ = olat
    with pytest.raises(ValueError, match="numbers"):
        await client.read_node("1001", "1%3A2")


async def test_list_folder(olat: tuple[OlatClient, respx.MockRouter]) -> None:
    client, router = olat
    route = router.get("/auth/RepositoryEntry/1001/CourseNode/13/path%3D~~Slides/0").respond(
        text=course_page(fixture("folder.html"))
    )
    entries = await client.list_folder("1001", "13", "Slides")
    assert [e.name for e in entries] == ["Slides", "sheet 1.pdf", "notes.txt"]
    assert route.called
    router.get("/auth/RepositoryEntry/1001/CourseNode/14").respond(text=course_page("<p>x</p>"))
    with pytest.raises(NotFoundError):
        await client.list_folder("1001", "14")


async def test_download(olat: tuple[OlatClient, respx.MockRouter], tmp_path: Path) -> None:
    client, router = olat
    router.get("/auth/RepositoryEntry/1001/CourseNode/13").respond(
        text=course_page(fixture("folder.html"))
    )
    post = router.post("/auth/1%3A2%3A4%3Aofo_200%3Afid/").mock(
        return_value=commands(redirect="/m/dl1/")
    )
    router.get("/m/dl1/").respond(content=b"x" * 10)
    out = await client.download("1001", "13", "/sheet 1.pdf", tmp_path)
    assert out == tmp_path / "sheet 1.pdf"
    assert out.read_bytes() == b"x" * 10
    assert "download=1" in post.calls[0].request.content.decode()

    with pytest.raises(OlatError, match="larger"):
        await client.download("1001", "13", "sheet 1.pdf", tmp_path, max_bytes=5)
    assert not out.exists()
    for missing in ("nope.pdf", "notes.txt", "Slides"):
        with pytest.raises(NotFoundError):
            await client.download("1001", "13", missing, tmp_path)

    post.mock(return_value=commands())
    with pytest.raises(OlatError, match="download link"):
        await client.download("1001", "13", "sheet 1.pdf", tmp_path)


async def test_download_refuses_redirect_off_site(
    olat: tuple[OlatClient, respx.MockRouter], tmp_path: Path
) -> None:
    client, router = olat
    router.get("/auth/RepositoryEntry/1001/CourseNode/13").respond(
        text=course_page(fixture("folder.html"))
    )
    router.post("/auth/1%3A2%3A4%3Aofo_200%3Afid/").mock(
        return_value=commands(redirect="https://evil.example/m/x")
    )
    with pytest.raises(ReadOnlyViolationError):
        await client.download("1001", "13", "sheet 1.pdf", tmp_path)


async def test_forum(olat: tuple[OlatClient, respx.MockRouter]) -> None:
    client, router = olat
    router.get("/auth/RepositoryEntry/1001/CourseNode/14").respond(
        text=course_page(fixture("forum.html"))
    )
    router.post("/auth/1%3A2%3A5%3Aofo_300%3Afid/").mock(
        return_value=commands(
            fixture("thread.html"), businessPath=f"{BASE}/auth/RepositoryEntry/1001/Message/5"
        )
    )
    threads = await client.forum_threads("1001", "14")
    assert [t.title for t in threads] == ["Exam dates", "Locked thread"]
    thread = await client.read_thread("1001", "14", 0)
    assert thread.url.endswith("/Message/5")
    assert [p.author for p in thread.posts] == ["Example, Tutor", "Example, Student"]
    for index in (1, 2, -1):
        with pytest.raises(NotFoundError):
            await client.read_thread("1001", "14", index)


async def test_news_feed(olat: tuple[OlatClient, respx.MockRouter]) -> None:
    client, router = olat
    router.get("/auth/MyCoursesSite/0").respond(text=fixture("courses.html"))
    router.get("/auth/HomeSite/4242/notifications/0").respond(text=fixture("notifications.html"))
    tab = router.post("/auth/7:1:2:2:1/").mock(
        return_value=commands(f'<p>Feed</p><a href="{RSS}">{RSS}</a>')
    )
    assert await client.find_news_feed_url() == RSS
    assert tab.calls[0].request.content.decode() == "taid=2&_csrf=csrf-noti"
    router.get("/rss/personal/someone/token123/olat.rss").respond(text=fixture("feed.rss"))
    assert (await client.news(RSS))[0].title == "New file in Materials"
    router.get("/ical/user/someone/t.ics").respond(text=fixture("feed.ics"))
    events = await client.calendar(f"{BASE}/ical/user/someone/t.ics")
    assert events[0].summary == "Lecture, week 1"


async def test_news_feed_lookup_failures(olat: tuple[OlatClient, respx.MockRouter]) -> None:
    client, router = olat
    courses = router.get("/auth/MyCoursesSite/0").respond(text="<html><body></body></html>")
    with pytest.raises(OlatError, match="home page"):
        await client.find_news_feed_url()
    courses.respond(text=fixture("courses.html"))
    notifications = router.get("/auth/HomeSite/4242/notifications/0").respond(
        text="<html><body></body></html>"
    )
    with pytest.raises(OlatError, match="RSS tab"):
        await client.find_news_feed_url()
    notifications.respond(text=fixture("notifications.html"))
    router.post("/auth/7:1:2:2:1/").mock(return_value=commands("<p>none</p>"))
    with pytest.raises(OlatError, match="did not show"):
        await client.find_news_feed_url()


async def test_keep_alive(olat: tuple[OlatClient, respx.MockRouter]) -> None:
    client, router = olat
    route = router.get("/auth/MyCoursesSite/0").respond(text=fixture("courses.html"))
    assert await client.keep_alive()
    route.respond(text=fixture("signed_out.html"))
    assert not await client.keep_alive()
