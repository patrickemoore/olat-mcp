"""Text of Excel (.xlsx) files: each sheet's rows as tab-separated lines."""

from __future__ import annotations

import re
from html import unescape
from typing import TYPE_CHECKING

from olat_mcp.extract.office import check_parts, open_package, read_part

if TYPE_CHECKING:
    import zipfile

_SHEET = re.compile(r"xl/worksheets/sheet(\d+)\.xml")
_TEXT = re.compile(r"<t(?: [^>]*)?>([^<]*)</t>")
# Rows, cells and strings are found by splitting on closing tags, never with a lazy ``.*?``
# across the document, so a hostile file with unclosed tags still takes linear time.
_ROW_START = re.compile(r"<row[ >]")
_CELL = re.compile(r"<c((?: [^>]*?)?)(/?)>")
_VALUE = re.compile(r"<v>([^<]*)</v>")


def sheets(data: bytes) -> list[str]:
    """The rows of each sheet of an .xlsx, in sheet order."""
    with open_package(data) as pack:
        shared = _shared(pack)
        names = sorted((int(m[1]), m[0]) for n in pack.namelist() if (m := _SHEET.fullmatch(n)))
        check_parts(pack, [name for _, name in names])
        return ["\n".join(_rows(read_part(pack, name), shared)) for _, name in names]


def _shared(pack: zipfile.ZipFile) -> list[str]:
    if "xl/sharedStrings.xml" not in pack.namelist():
        return []
    xml = read_part(pack, "xl/sharedStrings.xml")
    return [unescape("".join(_TEXT.findall(si))) for si in xml.split("</si>")[:-1]]


def _rows(xml: str, shared: list[str]) -> list[str]:
    pieces = (_ROW_START.split(piece) for piece in xml.split("</row>"))
    rows = ("\t".join(_cells(p[-1], shared)) for p in pieces if len(p) > 1)
    return [row.rstrip("\t") for row in rows if row.strip()]


def _cells(row: str, shared: list[str]) -> list[str]:
    cells = []
    for piece in row.split("</c>"):
        for match in _CELL.finditer(piece):
            body = "" if match[2] else piece[match.end() :]
            cells.append(_cell(match[1], body, shared))
    return cells


def _cell(attributes: str, body: str, shared: list[str]) -> str:
    if 't="inlineStr"' in attributes:
        return unescape("".join(_TEXT.findall(body)))
    value = _VALUE.search(body)
    if value is None:
        return ""
    if 't="s"' in attributes and value[1].isdigit() and int(value[1]) < len(shared):
        return shared[int(value[1])]
    return unescape(value[1])
