"""What the tools return. Internal fields such as OLAT event handles are left out."""

from __future__ import annotations

from typing import TypedDict


class CourseInfo(TypedDict):
    """A course on the user's list."""

    key: str
    title: str
    reference: str
    semester: str
    url: str


class MenuNode(TypedDict):
    """One entry of a course menu."""

    id: str
    title: str
    type: str
    depth: int
    parent_id: str | None
    url: str


class Page(TypedDict):
    """The readable content of a course node."""

    title: str
    markdown: str
    url: str


class FolderItem(TypedDict):
    """A file or subfolder in a folder node."""

    name: str
    is_folder: bool
    type: str
    size: str
    created_by: str


class Folder(TypedDict):
    """The contents of one folder."""

    path: str
    url: str
    entries: list[FolderItem]


class ThreadSummary(TypedDict):
    """A row of a forum's thread list."""

    index: int
    title: str
    author: str
    last_modified: str
    posts: int
    unread: int


class Post(TypedDict):
    """One message in a forum thread."""

    title: str
    author: str
    date: str
    markdown: str


class ForumThread(TypedDict):
    """An opened forum thread."""

    url: str
    posts: list[Post]


class NewsItem(TypedDict):
    """One entry of the subscription news feed."""

    title: str
    link: str
    published: str | None
    text: str


class FileText(TypedDict):
    """One part of the text of a course file."""

    name: str
    url: str
    part: int
    parts: int
    text: str
