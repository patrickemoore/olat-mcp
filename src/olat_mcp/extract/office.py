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
_SLIDE = re.compile(r"ppt/slides/slide(\d+)\.xml")
_PARAGRAPH = re.compile(r"<(?:a|w):p[ >].*?</(?:a|w):p>|<(?:a|w):p/>", re.DOTALL)
_RUN = re.compile(r"<(a|w):t(?: [^>]*)?>([^<]*)</\1:t>")


def slides(data: bytes) -> list[str]:
    """The text of each slide of a .pptx, in slide order."""
    with open_package(data) as pack:
        names = sorted((int(m[1]), m[0]) for n in pack.namelist() if (m := _SLIDE.fullmatch(n)))
        return ["\n".join(_lines(read_part(pack, name))) for _, name in names]


def paragraphs(data: bytes) -> list[str]:
    """The paragraphs of a .docx, in document order."""
    with open_package(data) as pack:
        return _lines(read_part(pack, "word/document.xml"))


def _lines(xml: str) -> list[str]:
    found = (unescape("".join(r[1] for r in _RUN.findall(p))) for p in _PARAGRAPH.findall(xml))
    return [line for line in found if line.strip()]


def open_package(data: bytes) -> zipfile.ZipFile:
    """Open an Office file, which is a zip package."""
    try:
        return zipfile.ZipFile(BytesIO(data))
    except zipfile.BadZipFile as exc:
        msg = "not a readable Office file"
        raise ValueError(msg) from exc


def read_part(pack: zipfile.ZipFile, name: str) -> str:
    """One XML part of the package as text, refusing parts that unpack too large."""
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
