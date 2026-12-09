import pytest
from fake_olat import COURSE, FINISHED_COURSE, OTHER_COURSE, PAGE, PROJECT, ROOT

from e2e.conftest import SiteClient
from olat_mcp.client import NotFoundError


async def test_list_courses(olat_site: SiteClient) -> None:
    _, client = olat_site
    assert [c.key for c in await client.list_courses()] == [COURSE, OTHER_COURSE]
    every = await client.list_courses(include_finished=True)
    assert [c.key for c in every] == [COURSE, OTHER_COURSE, FINISHED_COURSE]
    assert every[2].semester == "FS 2025"


async def test_find_course(olat_site: SiteClient) -> None:
    _, client = olat_site
    assert (await client.find_course(FINISHED_COURSE)).title == "25FS Example Seminar on Testing"
    assert (await client.find_course("algorithms")).key == COURSE
    with pytest.raises(NotFoundError, match="3 courses"):
        await client.find_course("example")


async def test_course_tree_expands_collapsed_branch(olat_site: SiteClient) -> None:
    site, client = olat_site
    nodes = await client.course_tree(COURSE)
    assert [n.id for n in nodes] == [ROOT, PAGE, PROJECT, "21", "22", "13", "14"]
    assert [n.type for n in nodes] == [
        "course", "page", "structure", "page", "task", "folder", "forum"
    ]  # fmt: skip
    assert nodes[3].parent_id == PROJECT
    assert ("GET", f"/auth/RepositoryEntry/{COURSE}/CourseNode/{PROJECT}") in site.requests
    assert [n.title for n in await client.course_tree(OTHER_COURSE)] == [
        "Introduction to Example Studies"
    ]


async def test_unknown_course(olat_site: SiteClient) -> None:
    _, client = olat_site
    with pytest.raises(NotFoundError):
        await client.course_tree("9999")


async def test_read_node_inlines_iframe(olat_site: SiteClient) -> None:
    _, client = olat_site
    content = await client.read_node(COURSE, PAGE)
    assert content.title == "26HS Example Course on Algorithms (L+E)"
    assert content.markdown.startswith("Intro\n\n# Welcome")
    assert "(https://lms.uzh.ch/m/0a1b2c3d/slides/intro.pdf)" in content.markdown
    assert content.embedded == ["/m/0a1b2c3d/page.html"]
    root = await client.read_node(COURSE, ROOT)
    assert root.markdown == "Welcome to the example course."
