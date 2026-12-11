"""Pick the reader for a file by its name and turn it into labelled sections of text."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import PurePosixPath
from typing import TYPE_CHECKING

from olat_mcp.extract import notebook, office, pdf, plain, sheets

if TYPE_CHECKING:
    from collections.abc import Callable

_READERS: dict[str, tuple[str, Callable[[bytes], list[str]]]] = {
    ".pdf": ("Page", pdf.pages),
    ".pptx": ("Slide", office.slides),
    ".docx": ("", office.paragraphs),
    ".xlsx": ("Sheet", sheets.sheets),
    ".ipynb": ("", notebook.cells),
    ".html": ("", plain.html),
    ".htm": ("", plain.html),
    **dict.fromkeys(plain.TEXT_SUFFIXES, ("", plain.text)),
}


@dataclass(frozen=True, slots=True)
class Extracted:
    """The text of a file: one section per page or slide, or paragraphs for other files."""

    sections: list[str]
    empty_note: str = ""


def extract(name: str, data: bytes) -> Extracted:
    """The text of the file ``name`` with content ``data``.

    Raises:
        ValueError: If the file type has no text this module can read.
    """
    suffix = PurePosixPath(name).suffix.casefold()
    if suffix not in _READERS:
        known = ", ".join(sorted(_READERS))
        msg = f"can't read text from {suffix or 'files without an extension'}; supported: {known}"
        raise ValueError(msg)
    label, read = _READERS[suffix]
    raw = read(data)
    sections = [_label(label, i, s) for i, s in enumerate(raw, 1) if label or s.strip()]
    if any(s.strip() for s in raw):
        return Extracted(sections)
    return Extracted([], "The file has no text layer (it may be scanned images).")


def _label(label: str, number: int, text: str) -> str:
    return f"## {label} {number}\n\n{text.strip()}".rstrip() if label else text.strip()
