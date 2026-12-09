"""Text of Excel (.xlsx) files: each sheet's rows as tab-separated lines."""

from __future__ import annotations

import re
from html import unescape
from typing import TYPE_CHECKING

from olat_mcp.extract.office import open_package, read_part

if TYPE_CHECKING:
    import zipfile

_SHEET = re.compile(r"xl/worksheets/sheet(\d+)\.xml")
_SHARED = re.compile(r"<si>(.*?)</si>", re.DOTALL)
_TEXT = re.compile(r"<t(?: [^>]*)?>([^<]*)</t>")
_ROW = re.compile(r"<row[ >].*?</row>", re.DOTALL)
_CELL = re.compile(r"<c((?: [^>]*)?)(?:/>|>(.*?)</c>)", re.DOTALL)
_VALUE = re.compile(r"<v>([^<]*)</v>")


def sheets(data: bytes) -> list[str]:
    """The rows of each sheet of an .xlsx, in sheet order."""
    with open_package(data) as pack:
        shared = _shared(pack)
        names = sorted((int(m[1]), m[0]) for n in pack.namelist() if (m := _SHEET.fullmatch(n)))
        return ["\n".join(_rows(read_part(pack, name), shared)) for _, name in names]


def _shared(pack: zipfile.ZipFile) -> list[str]:
    if "xl/sharedStrings.xml" not in pack.namelist():
        return []
    xml = read_part(pack, "xl/sharedStrings.xml")
    return [unescape("".join(_TEXT.findall(si))) for si in _SHARED.findall(xml)]


def _rows(xml: str, shared: list[str]) -> list[str]:
    rows = (
        "\t".join(_cell(a, body or "", shared) for a, body in _CELL.findall(r))
        for r in _ROW.findall(xml)
    )
    return [row.rstrip("\t") for row in rows if row.strip()]


def _cell(attributes: str, body: str, shared: list[str]) -> str:
    if 't="inlineStr"' in attributes:
        return unescape("".join(_TEXT.findall(body)))
    value = _VALUE.search(body)
    if value is None:
        return ""
    if 't="s"' in attributes and value[1].isdigit() and int(value[1]) < len(shared):
        return shared[int(value[1])]
    return unescape(value[1])
