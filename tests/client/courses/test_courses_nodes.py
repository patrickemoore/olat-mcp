import pytest
from helpers import Mocked, course_page, fixture

from olat_mcp.client import NotFoundError, node_url

PAGE = (
    "<p>Intro</p><iframe src='/m/abc/page.html'></iframe>"
    "<iframe src='/m/abc/file.pdf'></iframe><iframe src='https://video.example/x'></iframe>"
)


def test_node_url() -> None:
    assert node_url("1", "2") == "https://lms.uzh.ch/url/RepositoryEntry/1/CourseNode/2"


async def test_tree_expands_collapsed_nodes(olat: Mocked) -> None:
    client, router = olat
    router.get("/auth/RepositoryEntry/1001").respond(text=course_page())
    router.get("/auth/RepositoryEntry/1001/CourseNode/12").respond(text=course_page(expanded=True))
    nodes = await client.course_tree("1001")
    assert [n.id for n in nodes] == ["10", "11", "12", "21", "22", "13", "14"]


async def test_tree_gives_up_on_empty_branch(olat: Mocked) -> None:
    client, router = olat
    router.get("/auth/RepositoryEntry/1001").respond(text=course_page())
    empty = router.get("/auth/RepositoryEntry/1001/CourseNode/12").respond(text=course_page())
    nodes = await client.course_tree("1001")
    assert [n.id for n in nodes] == ["10", "11", "12", "13", "14"]
    assert empty.call_count == 1


async def test_tree_not_found(olat: Mocked) -> None:
    client, router = olat
    router.get("/auth/RepositoryEntry/5").respond(text="<html><body>no</body></html>")
    with pytest.raises(NotFoundError):
        await client.course_tree("5")


async def test_read_node_inlines_single_page(olat: Mocked) -> None:
    client, router = olat
    router.get("/auth/RepositoryEntry/1001/CourseNode/11").respond(text=course_page(PAGE))
    html = {"content-type": "text/html"}
    router.get("/m/abc/page.html").respond(text=fixture("page.html"), headers=html)
    router.get("/m/abc/file.pdf").respond(content=b"%PDF", headers={"content-type": "x/pdf"})
    content = await client.read_node("1001", "11")
    assert content.markdown.startswith("Intro\n\n# Welcome")
    assert "(https://lms.uzh.ch/m/abc/slides/intro.pdf)" in content.markdown


async def test_ids_must_be_numbers(olat: Mocked) -> None:
    client, _ = olat
    with pytest.raises(ValueError, match="numbers"):
        await client.read_node("1001", "1%3A2")
