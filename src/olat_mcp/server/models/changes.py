"""What the changes tool returns."""

from __future__ import annotations

from typing import TypedDict


class Change(TypedDict):
    """Something new or updated in a course."""

    kind: str
    title: str
    where: str
    changed: str
    url: str


class Changes(TypedDict):
    """Changes since a time, newest first, and since when files and pages are tracked."""

    tracking_since: str
    changes: list[Change]
