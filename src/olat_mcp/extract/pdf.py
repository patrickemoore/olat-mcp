"""PDF text with pypdf, page by page."""

from __future__ import annotations

from io import BytesIO

from pypdf import PdfReader
from pypdf.errors import PdfReadError

MAX_PAGES = 1000  # lecture scripts stay well below; keeps a hostile file from running long


def pages(data: bytes) -> list[str]:
    """The text of each page of a PDF.

    Raises:
        ValueError: If the bytes are not a PDF pypdf can read, or it is encrypted.
    """
    try:
        reader = PdfReader(BytesIO(data))
        if reader.is_encrypted:
            msg = "the PDF is password protected"
            raise ValueError(msg)
        return [page.extract_text() or "" for page in reader.pages[:MAX_PAGES]]
    except PdfReadError as exc:
        msg = f"not a readable PDF: {exc}"
        raise ValueError(msg) from exc
