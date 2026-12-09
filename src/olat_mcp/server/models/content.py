"""Course menus, pages and folders as the tools return them."""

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


class FileText(TypedDict):
    """One part of the text of a course file."""

    name: str
    url: str
    part: int
    parts: int
    text: str
