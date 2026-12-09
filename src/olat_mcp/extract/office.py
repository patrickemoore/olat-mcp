"""Text of PowerPoint (.pptx) and Word (.docx) files, read straight from their XML.

Only the ``<a:t>`` / ``<w:t>`` text runs are taken, with regular expressions rather than an
XML parser, so entity tricks in a hostile file have nothing to expand.
"""

from __future__ import annotations

import re
import zipfile
from html import unescape
from io import BytesIO

MAX_XML_BYTES = 20 * 1024 * 1024  # per part, after decompression: stops zip bombs
MAX_TOTAL_BYTES = 50 * 1024 * 1024  # all parts together, so many slides can't add up
MAX_SLIDES = 1000
_SLIDE = re.compile(r"ppt/slides/slide(\d+)\.xml")
# Paragraphs end at a closing tag; splitting on it keeps hostile input linear in time.
_PARAGRAPH_END = re.compile(r"</(?:a|w):p>|<(?:a|w):p/>")
_RUN = re.compile(r"<(a|w):t(?: [^>]*)?>([^<]*)</\1:t>")


def slides(data: bytes) -> list[str]:
    """The text of each slide of a .pptx, in slide order."""
    with _open(data) as pack:
        names = sorted((int(m[1]), m[0]) for n in pack.namelist() if (m := _SLIDE.fullmatch(n)))
        if len(names) > MAX_SLIDES:
            msg = f"more than {MAX_SLIDES} slides"
            raise ValueError(msg)
        if sum(pack.getinfo(name).file_size for _, name in names) > MAX_TOTAL_BYTES:
            msg = "the slides are too large to read"
            raise ValueError(msg)
        return ["\n".join(_lines(_part(pack, name))) for _, name in names]


def paragraphs(data: bytes) -> list[str]:
    """The paragraphs of a .docx, in document order."""
    with _open(data) as pack:
        return _lines(_part(pack, "word/document.xml"))


def _lines(xml: str) -> list[str]:
    found = (unescape("".join(r[1] for r in _RUN.findall(p))) for p in _PARAGRAPH_END.split(xml))
    return [line for line in found if line.strip()]


def _open(data: bytes) -> zipfile.ZipFile:
    try:
        return zipfile.ZipFile(BytesIO(data))
    except zipfile.BadZipFile as exc:
        msg = "not a readable Office file"
        raise ValueError(msg) from exc


def _part(pack: zipfile.ZipFile, name: str) -> str:
    try:
        info = pack.getinfo(name)
    except KeyError as exc:
        msg = f"not a readable Office file: {name} is missing"
        raise ValueError(msg) from exc
    if info.file_size > MAX_XML_BYTES:
        msg = f"{name} is too large to read"
        raise ValueError(msg)
    with pack.open(info) as part:
        return part.read(MAX_XML_BYTES + 1).decode("utf-8", errors="replace")
