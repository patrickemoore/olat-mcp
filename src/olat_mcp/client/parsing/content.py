"""The readable content of a course node page."""

from __future__ import annotations

from dataclasses import dataclass

from selectolax.lexbor import LexborHTMLParser

from olat_mcp.client.parsing.markdown import to_markdown
from olat_mcp.client.parsing.text import text

# Page furniture inside the main content area that is not content.
_CHROME = (
    "script, style, .o_toolbar, .o_button_group, .dropdown-menu, .o_table_toolbar, "
    ".o_table_tools, .o_table_batch_buttons, .o_noti, .o_breadcrumb_bar, .sr-only, .modal, "
    ".o_course_pagination, .o_empty_state"
)


@dataclass(frozen=True, slots=True)
class NodeContent:
    """The readable content of a course node."""

    title: str
    markdown: str
    embedded: list[str]
    is_folder: bool


def parse_node_content(html: str, base_url: str) -> NodeContent:
    """Extract the main content of a course node as Markdown.

    Single pages show their HTML in an iframe; their URLs are returned in ``embedded``
    for the caller to fetch.
    """
    tree = LexborHTMLParser(html)
    title = text(tree.css_first("title"))
    main = tree.css_first("#o_main_center_content_inner")
    if main is None:
        return NodeContent(title, "", [], is_folder=False)
    embedded = [src for f in main.css("iframe[src]") if (src := f.attributes.get("src") or "")]
    is_folder = main.css_first("tr.o_folder_row, .o_folder") is not None
    for junk in main.css(_CHROME):
        junk.decompose()
    return NodeContent(title, to_markdown(main, base_url), embedded, is_folder)
