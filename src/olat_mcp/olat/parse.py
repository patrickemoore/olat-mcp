"""Parsers for the server-rendered HTML of OLAT pages.

Every function takes HTML and returns plain dataclasses, so the parsers can be tested
against saved, scrubbed fixtures without a network.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from selectolax.lexbor import LexborHTMLParser, LexborNode

from olat_mcp.olat.events import FormEvent, parse_event
from olat_mcp.olat.markdown import to_markdown

# Course menu icons and the node type each one stands for.
NODE_TYPES = {
    "o_CourseModule_icon": "course",
    "o_st_icon": "structure",
    "o_sp_icon": "page",
    "o_bc_icon": "folder",
    "o_fo_icon": "forum",
    "o_blog_icon": "blog",
    "o_info_icon": "info",
    "o_infomsg_icon": "info",
    "o_co_icon": "contact",
    "o_tu_icon": "external",
    "o_ll_icon": "links",
    "o_cal_icon": "calendar",
    "o_gta_icon": "task",
    "o_ta_icon": "task",
    "o_iqtest_icon": "test",
    "o_iqself_icon": "self-test",
    "o_iqsurv_icon": "survey",
    "o_survey_icon": "survey",
    "o_en_icon": "enrolment",
    "o_ms_icon": "assessment",
    "o_wiki_icon": "wiki",
    "o_podcast_icon": "podcast",
    "o_video_icon": "video",
    "o_document_icon": "document",
    "o_cp_icon": "content-package",
    "o_scorm_icon": "scorm",
    "o_cl_icon": "checklist",
    "o_dialog_icon": "file-discussion",
}

_COURSE_KEY = re.compile(r"/RepositoryEntry/(\d+)")
# Page furniture inside the main content area that is not content.
_CHROME = (
    "script, style, .o_toolbar, .o_button_group, .dropdown-menu, .o_table_toolbar, "
    ".o_table_tools, .o_table_batch_buttons, .o_noti, .o_breadcrumb_bar, .sr-only, .modal, "
    ".o_course_pagination, .o_empty_state"
)


@dataclass(frozen=True)
class Course:
    """A course on the user's course list."""

    key: str
    title: str
    reference: str
    semester: str


@dataclass(frozen=True)
class TreeNode:
    """One entry of a course menu."""

    id: str
    title: str
    type: str
    depth: int
    parent_id: str | None
    has_children: bool


@dataclass(frozen=True)
class NodeContent:
    """The readable content of a course node."""

    title: str
    markdown: str
    embedded: list[str]
    is_folder: bool


@dataclass(frozen=True)
class FolderEntry:
    """A file or subfolder in a folder node."""

    name: str
    is_folder: bool
    type: str
    size: str
    created_by: str
    download: FormEvent | None


@dataclass(frozen=True)
class ForumThread:
    """A row of a forum's thread table."""

    index: int
    title: str
    author: str
    last_modified: str
    posts: int
    unread: int
    open_event: FormEvent | None


@dataclass(frozen=True)
class ForumPost:
    """One message in a forum thread."""

    title: str
    author: str
    date: str
    markdown: str


def _text(node: LexborNode | None) -> str:
    return re.sub(r"\s+", " ", node.text(separator=" ")).strip() if node else ""


def parse_courses(html: str) -> list[Course]:
    """Parse the course list (``/auth/MyCoursesSite/0`` or a tab of it)."""
    courses: list[Course] = []
    for item in LexborHTMLParser(html).css(".o_repo_entry_list_item"):
        link = item.css_first("h3 a[href*='RepositoryEntry']")
        match = _COURSE_KEY.search(link.attributes.get("href") or "") if link else None
        if match is None:
            continue
        courses.append(
            Course(
                key=match.group(1),
                title=_text(link),
                reference=_text(item.css_first(".o_external_ref")),
                semester=_text(item.css_first(".o_lifecycle")),
            )
        )
    return courses


def parse_tree(html: str) -> list[TreeNode]:
    """Parse the course menu. Collapsed branches only show once a node in them is opened."""
    nodes: list[TreeNode] = []
    for li in LexborHTMLParser(html).css(".o_tree li[data-nodeid]"):
        div = next((c for c in li.iter() if c.tag == "div"), None)
        link = div.css_first(".o_tree_link a") if div else None
        icon = link.css_first("i.o_icon") if link else None
        classes = (icon.attributes.get("class") or "").split() if icon else []
        ancestors = []
        node = li.parent
        while node is not None:
            if node.tag == "li" and "data-nodeid" in node.attributes:
                ancestors.append(node)
            node = node.parent
        nodes.append(
            TreeNode(
                id=li.attributes.get("data-nodeid") or "",
                title=(link.attributes.get("title") or _text(link)) if link else "",
                type=next((NODE_TYPES[c] for c in classes if c in NODE_TYPES), ""),
                depth=len(ancestors),
                parent_id=ancestors[0].attributes.get("data-nodeid") if ancestors else None,
                has_children=li.attributes.get("aria-expanded") is not None,
            )
        )
    return nodes


def parse_node_content(html: str, base_url: str) -> NodeContent:
    """Extract the main content of a course node as Markdown.

    Single pages show their HTML in an iframe; their URLs are returned in ``embedded``
    for the caller to fetch.
    """
    tree = LexborHTMLParser(html)
    title = _text(tree.css_first("title"))
    main = tree.css_first("#o_main_center_content_inner")
    if main is None:
        return NodeContent(title, "", [], is_folder=False)
    embedded = [src for f in main.css("iframe[src]") if (src := f.attributes.get("src") or "")]
    is_folder = main.css_first("tr.o_folder_row, .o_folder") is not None
    for junk in main.css(_CHROME):
        junk.decompose()
    return NodeContent(title, to_markdown(main, base_url), embedded, is_folder)


def parse_folder(html: str) -> list[FolderEntry]:
    """Parse the file table of a folder node."""
    entries: list[FolderEntry] = []
    table = LexborHTMLParser(html).css_first("table:has(tr.o_folder_row)")
    if table is None:
        return entries
    for row in table.css("tr.o_folder_row"):
        cells = {col: _text(td) for col, td in _columns(table, row).items()}
        folder = row.attributes.get("data-upload-folder")
        name = folder or row.attributes.get("data-drag-file") or cells.get("o_col_title", "")
        anchor = row.css_first("a:has(i.o_icon_download)")
        event = parse_event(_handler(anchor)) if anchor else None
        entries.append(
            FolderEntry(
                name=name,
                is_folder=folder is not None,
                type=cells.get("o_col_type", ""),
                size=cells.get("o_col_size", ""),
                created_by=cells.get("o_col_createdBy", ""),
                download=event if isinstance(event, FormEvent) else None,
            )
        )
    return entries


def _columns(table: LexborNode, row: LexborNode) -> dict[str, LexborNode]:
    """Map each cell of ``row`` to the ``o_col_*`` class of its column header."""
    names = [
        next((c for c in (th.attributes.get("class") or "").split() if c.startswith("o_col_")), "")
        for th in table.css("thead th")
    ]
    return {name: td for name, td in zip(names, row.css("td"), strict=False) if name}


def _handler(node: LexborNode) -> str:
    return node.attributes.get("onclick") or node.attributes.get("href") or ""


def parse_forum_threads(html: str) -> list[ForumThread]:
    """Parse the thread table of a forum node."""
    threads: list[ForumThread] = []
    table = LexborHTMLParser(html).css_first("table:has(th.o_col_thread)")
    if table is None:
        return threads
    for index, row in enumerate(table.css("tbody tr")):
        cells = _columns(table, row)
        link = cells["o_col_thread"].css_first("a") if "o_col_thread" in cells else None
        event = parse_event(_handler(link)) if link else None
        threads.append(
            ForumThread(
                index=index,
                title=_text(cells.get("o_col_thread")),
                author=_text(cells.get("o_col_creator")),
                last_modified=_text(cells.get("o_col_lastModified")),
                posts=_int(_text(cells.get("o_col_totalMessages"))),
                unread=_int(_text(cells.get("o_col_unreadMessages"))),
                open_event=event if isinstance(event, FormEvent) else None,
            )
        )
    return threads


def _int(text: str) -> int:
    digits = re.search(r"\d+", text)
    return int(digits.group()) if digits else 0


def parse_forum_posts(html: str, base_url: str) -> list[ForumPost]:
    """Parse the messages of an open forum thread."""
    posts: list[ForumPost] = []
    for message in LexborHTMLParser(html).css(".o_forum_message"):
        body = message.css_first(".o_forum_message_body")
        posts.append(
            ForumPost(
                title=_text(message.css_first(".o_forum_message_title")),
                author=_text(message.css_first(".o_author")),
                date=_text(message.css_first(".o_date")).removeprefix("Created on ").strip(),
                markdown=to_markdown(body, base_url) if body else "",
            )
        )
    return posts
