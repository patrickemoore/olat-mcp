"""Parser for the file table of a folder node."""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

from selectolax.lexbor import LexborHTMLParser

from olat_mcp.client.parsing.text import columns, form_event, text

if TYPE_CHECKING:
    from selectolax.lexbor import LexborNode

    from olat_mcp.client.events import FormEvent


@dataclass(frozen=True, slots=True)
class FolderEntry:
    """A file or subfolder in a folder node."""

    name: str
    is_folder: bool
    type: str
    size: str
    created_by: str
    download: FormEvent | None


def parse_folder(html: str) -> list[FolderEntry]:
    """Parse the file table of a folder node."""
    table = LexborHTMLParser(html).css_first("table:has(tr.o_folder_row)")
    return [_entry(table, row) for row in table.css("tr.o_folder_row")] if table else []


def _entry(table: LexborNode, row: LexborNode) -> FolderEntry:
    cells = {col: text(td) for col, td in columns(table, row).items()}
    folder = row.attributes.get("data-upload-folder")
    return FolderEntry(
        name=folder or row.attributes.get("data-drag-file") or cells.get("o_col_title", ""),
        is_folder=folder is not None,
        type=cells.get("o_col_type", ""),
        size=cells.get("o_col_size", ""),
        created_by=cells.get("o_col_createdBy", ""),
        download=form_event(row.css_first("a:has(i.o_icon_download)")),
    )
