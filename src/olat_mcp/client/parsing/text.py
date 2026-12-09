"""Helpers shared by the page parsers."""

from __future__ import annotations

import re
from typing import TYPE_CHECKING

from olat_mcp.client.events import FormEvent, parse_event

if TYPE_CHECKING:
    from selectolax.lexbor import LexborNode


def text(node: LexborNode | None) -> str:
    """The text of ``node`` with whitespace collapsed ("" for None)."""
    return re.sub(r"\s+", " ", node.text(separator=" ")).strip() if node else ""


def number(value: str) -> int:
    """The first whole number in ``value``, or 0."""
    digits = re.search(r"\d+", value)
    return int(digits.group()) if digits else 0


def form_event(node: LexborNode | None) -> FormEvent | None:
    """The flexi-form event an element fires when clicked, if any."""
    if node is None:
        return None
    event = parse_event(node.attributes.get("onclick") or node.attributes.get("href"))
    return event if isinstance(event, FormEvent) else None


def columns(table: LexborNode, row: LexborNode) -> dict[str, LexborNode]:
    """Map each cell of ``row`` to the ``o_col_*`` class of its column header."""
    names = [
        next((c for c in (th.attributes.get("class") or "").split() if c.startswith("o_col_")), "")
        for th in table.css("thead th")
    ]
    return {name: td for name, td in zip(names, row.css("td"), strict=False) if name}
