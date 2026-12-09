import json
import zipfile
from io import BytesIO

import pytest
import samples
from pypdf import PdfWriter

from olat_mcp.extract import extract, office, pdf


def test_pdf_pages_are_labelled() -> None:
    doc = extract("Week 1.PDF", samples.pdf(["Hello world", "Second page"]))
    assert doc.sections == ["## Page 1\n\nHello world", "## Page 2\n\nSecond page"]


def test_pptx_slides_in_number_order_with_entities() -> None:
    slides = [["Title", "b &amp; c"], [], *[[f"s{i}"] for i in range(3, 11)]]
    sections = extract("deck.pptx", samples.pptx(slides)).sections
    assert sections[:3] == ["## Slide 1\n\nTitle\nb & c", "## Slide 2", "## Slide 3\n\ns3"]
    assert sections[-1] == "## Slide 10\n\ns10"


def test_docx_paragraphs() -> None:
    assert extract("a.docx", samples.docx(["One", " ", "Two"])).sections == ["One", "Two"]


def test_text_and_html() -> None:
    assert extract("n.txt", b"a\r\n\r\n\r\nb").sections == ["a", "b"]
    assert extract("l.csv", "na\xefve".encode("latin-1")).sections == ["na\xefve"]
    assert extract("p.html", b"<h1>Hi</h1><p>there</p>").sections == ["# Hi\n\nthere"]
    assert extract("e.html", b"").empty_note


def test_notebook_cells() -> None:
    cells = [
        {"cell_type": "markdown", "source": ["# Lab 1\n", "Intro"]},
        {"cell_type": "code", "source": "print(1)\n", "outputs": [{"text": "1"}]},
        {"cell_type": "code", "source": []},
    ]
    meta = {"kernelspec": {"language": "python"}}
    data = json.dumps({"cells": cells, "metadata": meta}).encode()
    assert extract("lab.ipynb", data).sections == ["# Lab 1\nIntro", "```python\nprint(1)\n```"]


def test_scanned_pdf_has_a_note() -> None:
    doc = extract("scan.pdf", samples.pdf([""]))
    assert doc.sections == []
    assert "no text layer" in doc.empty_note


@pytest.mark.parametrize(
    ("name", "data", "error"),
    [
        ("a.zip", b"", r"can't read text from \.zip; supported: \.bib"),
        ("Makefile", b"", "files without an extension"),
        ("a.pdf", b"not a pdf", "not a readable PDF"),
        ("a.pptx", b"not a zip", "not a readable Office file"),
        ("a.docx", samples.pptx([["x"]]), "word/document.xml is missing"),
        ("a.ipynb", b"{}", "not a readable Jupyter notebook"),
        ("b.ipynb", b"[1]", "not a readable Jupyter notebook"),
    ],
)
def test_unreadable_files(name: str, data: bytes, error: str) -> None:
    with pytest.raises(ValueError, match=error):
        extract(name, data)


def test_encrypted_pdf_is_refused() -> None:
    writer = PdfWriter(clone_from=BytesIO(samples.pdf(["x"])))
    writer.encrypt("secret", algorithm="RC4-128")
    out = BytesIO()
    writer.write(out)
    with pytest.raises(ValueError, match="password protected"):
        pdf.pages(out.getvalue())


def test_huge_office_parts_are_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(office, "MAX_XML_BYTES", 10)
    out = BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as pack:
        pack.writestr("word/document.xml", "<w:p>" + " " * 1000 + "</w:p>")
    with pytest.raises(ValueError, match="too large"):
        office.paragraphs(out.getvalue())
