"""Forum threads and news as the tools return them."""

from __future__ import annotations

from typing import TypedDict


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
