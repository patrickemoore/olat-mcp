"""Parsers for an assessable node's page: its process steps and its performance summary."""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

from selectolax.lexbor import LexborHTMLParser

from olat_mcp.client.parsing.dates import parse_date
from olat_mcp.client.parsing.text import text

if TYPE_CHECKING:
    from datetime import datetime

    from selectolax.lexbor import LexborNode

_MAIN = "#o_main_center_content_inner"


@dataclass(frozen=True, slots=True)
class Step:
    """One step of a task, such as "Task submission", with its deadline if it has one."""

    title: str
    status: str
    due_text: str
    due: datetime | None
    note: str


@dataclass(frozen=True, slots=True)
class Result:
    """The performance summary: status label, each figure by its title, and comments."""

    status: str
    fields: dict[str, str]
    comment: str


def parse_steps(html: str) -> list[Step]:
    """The steps of a task node, in order. Empty for nodes without a process."""
    return [_step(s) for s in LexborHTMLParser(html).css(f"{_MAIN} .o_process .o_step")]


def _step(step: LexborNode) -> Step:
    metas = step.css(".o_header .o_meta")
    due = next((m for m in metas if _is_due(m)), None)
    return Step(
        title=text(step.css_first(".o_header .o_title")),
        status=text(step.css_first(".o_header .o_process_status_badge")),
        due_text=text(due),
        due=parse_date(text(due)) if due else None,
        note=" ".join(text(m) for m in metas if not _is_due(m)),
    )


def _is_due(meta: LexborNode) -> bool:
    return (meta.attributes.get("id") or "").endswith("_duedate")


def parse_result(html: str) -> Result | None:
    """The node's performance summary, or None if OLAT shows none."""
    main = LexborHTMLParser(html).css_first(_MAIN)
    summary = main.css_first(".o_assessment_preformance_summary") if main else None
    if main is None or summary is None:
        return None
    fields = {
        text(w.css_first(".o_widget_title")): text(w.css_first(".o_widget_main"))
        for w in summary.css(".o_widget")
    }
    comments = (c.text(separator="\n", strip=True) for c in main.css(".o_comment .panel-body"))
    return Result(text(summary.css_first(".o_aps_status")), fields, "\n\n".join(comments))
