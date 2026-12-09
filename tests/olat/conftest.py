from __future__ import annotations

from pathlib import Path

FIXTURES = Path(__file__).parent / "fixtures"

LEAF = (
    '<li data-nodeid="{id}"><div><span class="o_tree_link"><a href="javascript:;">'
    '<i class="o_icon o_icon-fw {icon}"></i> <span class="o_tree_item">{title}</span>'
    "</a></span></div></li>"
)
PROJECT_CHILDREN = (
    '<ul role="group">'
    + LEAF.format(id="21", icon="o_sp_icon", title="Overview")
    + LEAF.format(id="22", icon="o_gta_icon", title="Submission")
    + "</ul>"
)


def fixture(name: str) -> str:
    return (FIXTURES / name).read_text(encoding="utf-8")


def course_page(content: str = "", *, expanded: bool = False) -> str:
    """A course page with the menu (Project collapsed or expanded) and ``content``."""
    html = fixture("tree_head.html").replace("CONTENT", content)
    html = html.replace("EXPANDED", "true" if expanded else "false")
    return html.replace("CHILDREN", PROJECT_CHILDREN if expanded else "")
