"""Shared test helpers: fixture pages and fake OLAT AJAX answers."""

from __future__ import annotations

import json
from pathlib import Path

import httpx
import respx

from olat_mcp.client import OlatClient

type Mocked = tuple[OlatClient, respx.MockRouter]
FIXTURES = Path(__file__).parent / "client" / "fixtures"
BASE = "https://lms.uzh.ch"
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


def commands(html: str = "", *, redirect: str | None = None, **extra: str) -> httpx.Response:
    """An OLAT AJAX answer that redraws ``html`` and optionally redirects."""
    cmds: list[dict[str, object]] = [{"cmd": 2, "cda": {"cps": [{"hfrag": html}, {}]}}]
    if redirect:
        cmds.append({"cmd": 5, "cda": {"rurl": redirect}})
    return httpx.Response(200, text=json.dumps({"cmds": cmds, **extra}))
