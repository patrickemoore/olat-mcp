from helpers import course_page, fixture

from olat_mcp.client.parsing.content import parse_node_content

BASE = "https://lms.uzh.ch/auth/RepositoryEntry/1001/CourseNode/11"


def test_strips_chrome_and_keeps_iframes() -> None:
    html = course_page(
        "<div class='o_toolbar'>Tools</div><h2>Info</h2><p>Read <a href='/x'>this</a>.</p>"
        "<iframe src='/m/abc/page.html'></iframe><iframe></iframe>"
    )
    content = parse_node_content(html, BASE)
    assert content.title == "26HS Example Course on Algorithms (L+E)"
    assert content.markdown == "## Info\n\nRead [this](https://lms.uzh.ch/x)."
    assert content.embedded == ["/m/abc/page.html"]
    assert not content.is_folder


def test_without_main_area() -> None:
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
