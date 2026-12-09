"""A small HTML to Markdown converter, enough for OLAT pages and forum posts."""

from __future__ import annotations

import re
from typing import TYPE_CHECKING
from urllib.parse import urljoin

if TYPE_CHECKING:
    from collections.abc import Callable

    from selectolax.lexbor import LexborNode

_SKIP = {
    "head",
    "title",
    "script",
    "style",
    "noscript",
    "template",
    "button",
    "form",
    "select",
    "input",
    "svg",
}
_BLOCK = {"p", "div", "section", "article", "table", "pre", "blockquote"}
_WRAP = {
    **dict.fromkeys(_BLOCK, ("\n\n", "\n\n")),
    "ul": ("", "\n"),
    "ol": ("", "\n"),
}
_MARKS = {"strong": "**", "b": "**", "em": "*", "i": "*", "code": "`"}


def to_markdown(node: LexborNode, base_url: str) -> str:
    """Convert ``node`` and its children to Markdown, resolving links against ``base_url``."""
    text = _Converter(base_url).convert(node, 0)
    text = re.sub(r"[ \t]+\n", "\n", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


class _Converter:
    def __init__(self, base_url: str) -> None:
        self.base_url = base_url
        self.handlers: dict[str, Callable[[LexborNode, str, int], str]] = {
            "a": self.link,
            "li": self.item,
            "tr": self.row,
            "img": lambda n, _i, _d: f"[image: {alt}]" if (alt := n.attributes.get("alt")) else "",
            "br": lambda _n, _i, _d: "\n",
        }
        for level in range(1, 7):
            self.handlers[f"h{level}"] = self.heading

    def children(self, node: LexborNode, depth: int) -> str:
        parts: list[str] = []
        child = node.child
        while child is not None:
            parts.append(self.convert(child, depth))
            child = child.next
        return "".join(parts)

    def convert(self, node: LexborNode, depth: int) -> str:
        tag = node.tag or ""
        if tag == "-text":
            return re.sub(r"\s+", " ", node.text_content or "")
        if tag in _SKIP or tag.startswith("-"):
            return ""
        inner = self.children(node, depth + (tag in {"ul", "ol"}))
        if tag in self.handlers:
            return self.handlers[tag](node, inner, depth)
        if tag in _MARKS and inner.strip():
            return f"{_MARKS[tag]}{inner.strip()}{_MARKS[tag]}"
        before, after = _WRAP.get(tag, ("", ""))
        return f"{before}{inner}{after}"

    def link(self, node: LexborNode, inner: str, _depth: int) -> str:
        href = node.attributes.get("href") or ""
        if href and not href.startswith(("javascript:", "#")) and inner.strip():
            return f"[{inner.strip()}]({urljoin(self.base_url, href)})"
        return inner

    @staticmethod
    def heading(node: LexborNode, inner: str, _depth: int) -> str:
        return f"\n\n{'#' * int((node.tag or 'h1')[1])} {inner.strip()}\n\n"

    @staticmethod
    def item(node: LexborNode, inner: str, depth: int) -> str:
        bullet = "1." if node.parent is not None and node.parent.tag == "ol" else "-"
        return f"\n{'  ' * max(depth - 1, 0)}{bullet} {inner.strip()}"

    def row(self, node: LexborNode, _inner: str, depth: int) -> str:
        cells = [self.children(c, depth).strip().replace("|", "\\|") for c in node.css("td, th")]
        return "\n| " + " | ".join(cells) + " |"
