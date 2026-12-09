"""Deadlines, grades and the session status as the tools return them."""

from __future__ import annotations

from typing import TypedDict


class Deadline(TypedDict):
    """A dated step of a task or test, such as the submission deadline."""

    course: str
    item: str
    step: str
    status: str
    due: str | None
    due_text: str
    note: str
    url: str


class Grade(TypedDict):
    """The performance summary of a task, test or assessment node."""

    course: str
    item: str
    status: str
    fields: dict[str, str]
    comment: str
    url: str


class SessionStatus(TypedDict):
    """Whether the stored OLAT session still works."""

    signed_in: bool
    signed_in_at: str | None
    message: str
