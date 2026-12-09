"""The result shapes OpenAI documents for search and fetch."""

from __future__ import annotations

from typing import TypedDict


class SearchHit(TypedDict):
    """One search result; pass ``id`` to fetch."""

    id: str
    title: str
    url: str


class SearchResults(TypedDict):
    """What search returns."""

    results: list[SearchHit]


class Document(TypedDict):
    """What fetch returns: the full text of a course outline or a course node."""

    id: str
    title: str
    text: str
    url: str
    metadata: dict[str, str]
