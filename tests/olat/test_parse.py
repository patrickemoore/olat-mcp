from conftest import course_page, fixture

from olat_mcp.olat.events import FormEvent
from olat_mcp.olat.parse import (
    parse_courses,
    parse_folder,
    parse_forum_posts,
    parse_forum_threads,
    parse_node_content,
    parse_tree,
)

BASE = "https://lms.uzh.ch/auth/RepositoryEntry/1001/CourseNode/11"


def test_courses() -> None:
    courses = parse_courses(fixture("courses.html"))
    assert [(c.key, c.reference, c.semester) for c in courses] == [
        ("1001", "03VU00TEST01", "HS 2026"),
        ("1002", "03VU00TEST02", "HS 2026"),
    ]
    assert courses[0].title == "26HS Example Course on Algorithms (L+E)"


def test_collapsed_tree() -> None:
    nodes = parse_tree(course_page())
    assert [(n.id, n.type, n.depth, n.parent_id) for n in nodes] == [
        ("10", "course", 0, None),
        ("11", "page", 1, "10"),
        ("12", "structure", 1, "10"),
        ("13", "folder", 1, "10"),
        ("14", "forum", 1, "10"),
    ]
    assert [n.has_children for n in nodes] == [True, False, True, False, False]
    assert nodes[0].title == "26HS Example Course on Algorithms (L+E)"
    assert nodes[2].title == "Project"


def test_expanded_tree() -> None:
    nodes = parse_tree(course_page(expanded=True))
    children = [(n.id, n.type, n.depth, n.parent_id) for n in nodes if n.parent_id == "12"]
    assert children == [("21", "page", 2, "12"), ("22", "task", 2, "12")]


def test_node_content_strips_chrome_and_keeps_iframes() -> None:
    html = course_page(
        "<div class='o_toolbar'>Tools</div><h2>Info</h2><p>Read <a href='/x'>this</a>.</p>"
        "<iframe src='/m/abc/page.html'></iframe><iframe></iframe>"
    )
    content = parse_node_content(html, BASE)
    assert content.title == "26HS Example Course on Algorithms (L+E)"
    assert content.markdown == "## Info\n\nRead [this](https://lms.uzh.ch/x)."
    assert content.embedded == ["/m/abc/page.html"]
    assert not content.is_folder


def test_node_content_without_main_area() -> None:
    content = parse_node_content("<html><title>T</title></html>", BASE)
    assert (content.title, content.markdown, content.is_folder) == ("T", "", False)


def test_markdown_conversion() -> None:
    page = f"<div id='o_main_center_content_inner'>{fixture('page.html')}</div>"
    markdown = parse_node_content(page, "https://lms.uzh.ch/m/abc/page.html").markdown
    assert markdown == (
        "# Welcome\n\n"
        "This course covers **graphs** and *search*. See the "
        "[intro slides](https://lms.uzh.ch/m/abc/slides/intro.pdf).\n\n"
        "- Lecture on Mondays\n- Exercises\n  1. Sheet 1\n\n"
        "| Week | Topic |\n| 1 | Graphs \\| trees |\n\n"
        "Line\nbreak [image: diagram] nothing"
    )


def test_folder() -> None:
    entries = parse_folder(fixture("folder.html"))
    assert [(e.name, e.is_folder, e.type, e.size, e.created_by) for e in entries] == [
        ("Slides", True, "Folder", "3 Element(s)", ""),
        ("sheet 1.pdf", False, "pdf", "1.2 MB", "Example, Teacher"),
        ("notes.txt", False, "txt", "2 KB", "Example, Teacher"),
    ]
    assert entries[1].download == FormEvent("ofo_200", "o_fi201", "2", {"download": "1"})
    assert entries[2].download is None
    assert parse_node_content(course_page(fixture("folder.html")), BASE).is_folder


def test_no_folder_or_forum() -> None:
    assert parse_folder("<p>nothing</p>") == []
    assert parse_forum_threads("<p>nothing</p>") == []


def test_forum_threads() -> None:
    threads = parse_forum_threads(fixture("forum.html"))
    first, second = threads
    assert (first.title, first.author, first.posts, first.unread) == (
        "Exam dates",
        "Example, Tutor",
        3,
        2,
    )
    assert first.last_modified == "12/9/2026, 8:08 AM"
    assert first.open_event == FormEvent("ofo_300", "o_fi301", "2", {"select": "0"})
    assert (second.index, second.unread, second.open_event) == (1, 0, None)


def test_forum_posts() -> None:
    posts = parse_forum_posts(fixture("thread.html"), BASE)
    assert [(p.title, p.author, p.date) for p in posts] == [
        ("Exam dates", "Example, Tutor", "12/9/2026, 8:07 AM"),
        ("Re: Exam dates", "Example, Student", "12/9/2026, 9:00 AM"),
    ]
    assert posts[0].markdown == "The exam is on **15 January**."
    assert posts[1].markdown == ""
