"""Document ids for search and fetch: ``KEY`` for a course, ``KEY/NODE`` for a course node."""

from __future__ import annotations

import re
from typing import NamedTuple

_ID = re.compile(r"(\d+)(?:/(\d+))?")


class DocId(NamedTuple):
    """A course, or one node of it when ``node`` is set."""

    course: str
    node: str | None = None

    def __str__(self) -> str:
        """The id as search hands it out."""
        return self.course if self.node is None else f"{self.course}/{self.node}"


def parse_id(text: str) -> DocId:
    """Read an id that search returned.

    Raises:
        ValueError: If ``text`` is not such an id.
    """
    match = _ID.fullmatch(text.strip())
    if match is None:
        msg = f"not a document id from search: {text!r}"
        raise ValueError(msg)
    return DocId(match[1], match[2])
