"""Tiny but real PDF, PowerPoint and Word files, built in memory for the extraction tests."""

from __future__ import annotations

import zipfile
from io import BytesIO


def pdf(pages: list[str]) -> bytes:
    """A valid PDF with one line of Helvetica text per page."""
    count = len(pages)
    kids = " ".join(f"{3 + 2 * i} 0 R" for i in range(count))
    objects = [b"<< /Type /Catalog /Pages 2 0 R >>", f"<< /Type /Pages /Kids [{kids}] "
               f"/Count {count} >>".encode()]  # fmt: skip
    font = 3 + 2 * count
    for i, line in enumerate(pages):
        stream = f"BT /F1 12 Tf 72 720 Td ({line}) Tj ET".encode()
        objects.append(
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents {4 + 2 * i} 0 R "
            f"/Resources << /Font << /F1 {font} 0 R >> >> >>".encode()
        )
        objects.append(b"<< /Length %d >>\nstream\n%s\nendstream" % (len(stream), stream))
    objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    return _pdf_file(objects)


def _pdf_file(objects: list[bytes]) -> bytes:
    out, offsets = BytesIO(b"%PDF-1.4\n"), []
    out.seek(0, 2)
    for number, body in enumerate(objects, 1):
        offsets.append(out.tell())
        out.write(b"%d 0 obj\n%s\nendobj\n" % (number, body))
    xref = out.tell()
    out.write(b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1))
    out.write(b"".join(b"%010d 00000 n \n" % o for o in offsets))
    out.write(b"trailer\n<< /Size %d /Root 1 0 R >>\n" % (len(objects) + 1))
    out.write(b"startxref\n%d\n%%%%EOF\n" % xref)
    return out.getvalue()


def _zip(parts: dict[str, str]) -> bytes:
    out = BytesIO()
    with zipfile.ZipFile(out, "w") as pack:
        for name, text in parts.items():
            pack.writestr(name, text)
    return out.getvalue()


def _paragraph(ns: str, text: str) -> str:
    return f"<{ns}:p><{ns}:r><{ns}:t>{text}</{ns}:t></{ns}:r></{ns}:p>"


def pptx(slides: list[list[str]]) -> bytes:
    """A .pptx skeleton with the given lines on each slide."""
    parts = {"[Content_Types].xml": "<Types/>"}
    for number, lines in enumerate(slides, 1):
        body = "".join(_paragraph("a", line) for line in lines)
        parts[f"ppt/slides/slide{number}.xml"] = f"<p:sld><p:txBody>{body}</p:txBody></p:sld>"
    return _zip(parts)


def docx(paragraphs: list[str]) -> bytes:
    """A .docx skeleton with the given paragraphs."""
    body = "".join(_paragraph("w", p) for p in paragraphs) + "<w:p/>"
    return _zip({"word/document.xml": f"<w:document><w:body>{body}</w:body></w:document>"})


def xlsx(rows: list[list[str]]) -> bytes:
    """A one-sheet .xlsx: the first column as shared strings, the rest inline or numbers."""
    shared = [row[0] for row in rows]
    cells = [
        f'<row r="{r}"><c r="A{r}" t="s"><v>{r - 1}</v></c>'
        + "".join(_xlsx_cell(value) for value in row[1:])
        + "</row>"
        for r, row in enumerate(rows, 1)
    ]
    strings = "".join(f"<si><r><t>{s}</t></r></si>" for s in shared)
    sheet = f"<worksheet><sheetData>{''.join(cells)}</sheetData></worksheet>"
    return _zip(
        {"xl/sharedStrings.xml": f"<sst>{strings}</sst>", "xl/worksheets/sheet1.xml": sheet}
    )


def _xlsx_cell(value: str) -> str:
    if value.isdigit():
        return f"<c><v>{value}</v></c>"
    return f'<c t="inlineStr"><is><t>{value}</t></is></c>' if value else "<c/>"
