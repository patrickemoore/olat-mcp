"""What a course menu entry is called and what kind of node it is."""

from __future__ import annotations

import re
from typing import TYPE_CHECKING

from olat_mcp.client.parsing.text import text

if TYPE_CHECKING:
    from selectolax.lexbor import LexborNode

# Course menu icon classes are o_<code>_icon; these are the common node types.
NODE_TYPES = {
    "CourseModule": "course", "st": "structure", "sp": "page", "bc": "folder",
    "fo": "forum", "blog": "blog", "info": "info", "infomsg": "info", "co": "contact",
    "tu": "external", "ll": "links", "cal": "calendar", "gta": "task", "ta": "task",
    "iqtest": "test", "iqself": "self-test", "iqsurv": "survey", "survey": "survey",
    "en": "enrolment", "ms": "assessment", "wiki": "wiki", "podcast": "podcast",
    "video": "video", "livestream": "video", "document": "document",
    "cp": "content-package", "scorm": "scorm",
}  # fmt: skip
_ICON = re.compile(r"(?<!\S)o_(\w+?)_icon(?!\S)")


def node_type(icon: LexborNode | None) -> str:
    """The node type from its menu icon; document nodes show their file type's icon."""
    classes = (icon.attributes.get("class") or "") if icon else ""
    known = next((NODE_TYPES[c] for c in _ICON.findall(classes) if c in NODE_TYPES), "")
    return known or ("document" if "o_filetype_" in classes else "")


def label(link: LexborNode | None) -> str:
    """The menu label; its ``title`` attribute only when the label is cut short.

    The attribute often holds the node's description ("Noteworthy information" for "News").
    """
    shown = text(link.css_first(".o_tree_item") or link) if link else ""
    full = (link.attributes.get("title") or "") if link else ""
    return full if full and (not shown or shown.endswith(("...", "\u2026"))) else shown
