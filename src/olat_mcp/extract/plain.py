"""Plain text and HTML files."""

from __future__ import annotations

from selectolax.lexbor import LexborHTMLParser

from olat_mcp.client.parsing.markdown import to_markdown
from olat_mcp.client.safety import BASE_URL

TEXT_SUFFIXES = (
    ".txt", ".md", ".csv", ".tex", ".bib", ".py", ".r", ".java", ".c", ".cpp", ".js", ".sql",
    ".json", ".xml", ".yaml", ".yml", ".ttl",
)  # fmt: skip


def text(data: bytes) -> list[str]:
    """The paragraphs of a text file, decoded as UTF-8 (or Latin-1 if that fails)."""
    try:
        decoded = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        decoded = data.decode("latin-1")
    return [p for p in decoded.replace("\r\n", "\n").split("\n\n") if p.strip()]


def html(data: bytes) -> list[str]:
    """An HTML file as Markdown."""
    body = LexborHTMLParser(data.decode("utf-8", errors="replace")).body
    return [to_markdown(body, BASE_URL)] if body is not None else []
