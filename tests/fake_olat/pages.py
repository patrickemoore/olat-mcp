"""HTML the fake site serves for business paths, built from the synthetic fixtures."""

from __future__ import annotations

import re
from pathlib import Path

from helpers import LEAF, course_page, fixture

from fake_olat.data import (
    COURSE,
    DOCUMENT,
    DOCUMENT_EVENT,
    FOLDER,
    FORUM,
    HOME_ID,
    OTHER_COURSE,
    PAGE,
    PAGE_SRC,
    PROJECT,
    PROJECT_CHILDREN,
    SUBFOLDER,
    TASK,
)

E2E_FIXTURES = Path(__file__).parents[1] / "e2e" / "fixtures"
_NODE = re.compile(r"^/auth/RepositoryEntry/(\d+)(?:/CourseNode/(\d+))?(?:/path=~~([^/]+)/0)?$")
NO_MENU = "<html><head><title>Not found</title></head><body class='o_body'></body></html>"
OTHER_MENU = (
    "<html><head><title>Example Studies</title></head><body class='o_body'>"
    '<div class="o_tree"><ul>'
    + LEAF.format(id="30", icon="o_CourseModule_icon", title="Introduction to Example Studies")
    + '</ul></div><div id="o_main_center_content_inner"><p>Nothing yet.</p></div></body></html>'
)


def e2e_fixture(name: str) -> str:
    return (E2E_FIXTURES / name).read_text(encoding="utf-8")


def page(path: str) -> str | None:
    """The page at the (unquoted) business ``path``, or None if the site has no such page."""
    static = {
        "/auth/MyCoursesSite/0": "courses.html",
        f"/auth/HomeSite/{HOME_ID}/notifications/0": "notifications.html",
    }
    if path in static:
        return fixture(static[path])
    match = _NODE.match(path)
    if match is None:
        return None
    course, node, sub = match.groups()
    if course == COURSE:
        return _node_page(node or "", sub)
    return OTHER_MENU if course == OTHER_COURSE and not node else NO_MENU


def _node_page(node: str, sub: str | None) -> str | None:
    if sub is not None:
        return course_page(e2e_fixture("subfolder.html")) if sub == SUBFOLDER else None
    contents = {
        PAGE: f"<p>Intro</p><iframe src='{PAGE_SRC}'></iframe>",
        PROJECT: "<p>Everything about the project.</p>",
        FOLDER: fixture("folder.html"),
        FORUM: e2e_fixture("forum.html"),
        TASK: fixture("task.html"),
        DOCUMENT: "<div class='o_cnd_run'><a href='javascript:;' onclick=\"o_XHREvent("
        f"'{DOCUMENT_EVENT}',true,true,'cid','run.download','_csrf','csrf-doc'); return false;\">"
        "Download</a></div>",
    }
    content = contents.get(node, "<p>Welcome to the example course.</p>")
    return course_page(content, expanded=node in {PROJECT, *PROJECT_CHILDREN})
