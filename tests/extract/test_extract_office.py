"""Hostile Office files: unclosed paragraphs, many slides, large totals."""

from __future__ import annotations

import time
import zipfile
from io import BytesIO

import pytest
import samples

from olat_mcp.extract import office, sheets


def pack(parts: dict[str, str]) -> bytes:
    out = BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zipped:
        for name, text in parts.items():
            zipped.writestr(name, text)
    return out.getvalue()


def test_unclosed_paragraphs_take_linear_time() -> None:
    xml = "<w:p>" * 200_000 + "<w:p><w:r><w:t>end</w:t></w:r></w:p>"
    start = time.monotonic()
    assert office.paragraphs(pack({"word/document.xml": xml})) == ["end"]
    assert time.monotonic() - start < 2


def test_too_many_slides_are_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(office, "MAX_PARTS", 2)
    with pytest.raises(ValueError, match="more than 2 slides"):
        office.slides(samples.pptx([["a"], ["b"], ["c"]]))


def test_slides_too_large_together_are_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(office, "MAX_TOTAL_BYTES", 100)
    slide = "<a:p><a:r><a:t>" + "x" * 60 + "</a:t></a:r></a:p>"
    data = pack({"ppt/slides/slide1.xml": slide, "ppt/slides/slide2.xml": slide})
    with pytest.raises(ValueError, match="too large"):
        office.slides(data)


def test_unclosed_sheet_tags_take_linear_time() -> None:
    sheet = "<row><c>" * 100_000 + '<row r="1"><c t="inlineStr"><is><t>end</t></is></c></row>'
    strings = "<si>" * 100_000 + "<si><t>s</t></si>"
    data = pack({"xl/worksheets/sheet1.xml": sheet, "xl/sharedStrings.xml": strings})
    start = time.monotonic()
    assert sheets.sheets(data) == ["end"]
    assert time.monotonic() - start < 2
