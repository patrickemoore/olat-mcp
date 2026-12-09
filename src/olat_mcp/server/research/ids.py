"""Document ids for search and fetch.

``KEY`` is a course, ``KEY/NODE`` a course node, ``KEY/NODE/file/PATH`` a file in a folder
node and ``KEY/NODE/thread/N`` the Nth thread of a forum. Keys, nodes and thread numbers must
be digits, and file paths are checked again by the client, so fetch can't be steered anywhere
else.
"""

from __future__ import annotations

import re
from typing import NamedTuple

_ID = re.compile(r"(\d+)(?:/(\d+)(?:/file/(\S(?:.*\S)?)|/thread/(\d+))?)?", re.DOTALL)


class DocId(NamedTuple):
    """A course, one node of it, or a file or forum thread inside a node."""

    course: str
    node: str | None = None
    file: str | None = None
    thread: int | None = None

    def __str__(self) -> str:
        """The id as search hands it out."""
        if self.node is None:
            return self.course
        if self.file is not None:
            return f"{self.course}/{self.node}/file/{self.file}"
        if self.thread is not None:
            return f"{self.course}/{self.node}/thread/{self.thread}"
        return f"{self.course}/{self.node}"


def parse_id(text: str) -> DocId:
    """Read an id that search returned.

    Raises:
        ValueError: If ``text`` is not such an id.
    """
    match = _ID.fullmatch(text.strip())
    if match is None:
        msg = f"not a document id from search: {text!r}"
        raise ValueError(msg)
    course, node, file, thread = match.groups()
    return DocId(course, node, file, int(thread) if thread is not None else None)
