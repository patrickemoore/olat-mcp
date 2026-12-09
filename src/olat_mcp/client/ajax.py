"""Firing allow-listed OLAT UI events and reading OLAT's AJAX command answers."""

from __future__ import annotations

import json
import re
from typing import Any

from selectolax.lexbor import LexborHTMLParser

from olat_mcp.client.errors import OlatError, ReadOnlyViolationError
from olat_mcp.client.events import ComponentEvent, FormEvent, assert_read_only

_CSRF = re.compile(r"'_csrf','([^']+)'")
_REDRAW, _REDIRECT = 2, 5  # OLAT's AJAX command codes
_WRAPPED = re.compile(r"var r\s*=\s*")  # commands inside an HTML page: ``invoke(){var r = {...}``


def event_request(page_html: str, event: FormEvent | ComponentEvent) -> tuple[str, dict[str, str]]:
    """Check ``event`` and return the URL and form data that fire it from ``page_html``."""
    assert_read_only(event)
    if isinstance(event, ComponentEvent):
        csrf = event.params.get("_csrf") or ((m := _CSRF.search(page_html)) and m.group(1))
        action, data = event.url, {**event.params, "_csrf": csrf or ""}
    else:
        action, data = _form_request(page_html, event)
    if not action.startswith("/auth/"):
        msg = f"unexpected event target {action!r}"
        raise ReadOnlyViolationError(msg)
    return action, data


def _form_request(page_html: str, event: FormEvent) -> tuple[str, dict[str, str]]:
    form = LexborHTMLParser(page_html).css_first(f"form#{event.form_id}")
    if form is None:
        msg = f"form {event.form_id} not found on the page"
        raise OlatError(msg)
    csrf = form.css_first("input[name=_csrf]")
    data = {
        "_csrf": (csrf.attributes.get("value") or "") if csrf else "",
        "dispatchuri": event.dispatch_uri,
        "dispatchevent": event.dispatch_event,
        **event.params,
    }
    return form.attributes.get("action") or "", data


def command_html(commands: dict[str, Any]) -> str:
    """Join the HTML fragments of all redraw commands in an AJAX response."""
    return "\n".join(
        part.get("hfrag") or ""
        for cmd in commands.get("cmds", [])
        if cmd.get("cmd") == _REDRAW
        for part in cmd.get("cda", {}).get("cps", [])
    )


def command_redirect(commands: dict[str, Any]) -> str | None:
    """Return the redirect target of an AJAX response (used for downloads), if any."""
    for cmd in commands.get("cmds", []):
        if cmd.get("cmd") == _REDIRECT and cmd.get("cda", {}).get("rurl"):
            return str(cmd["cda"]["rurl"])
    return None


def parse_commands(body: str) -> dict[str, Any]:
    """OLAT's AJAX commands from an event answer: plain JSON, or wrapped in a small HTML page.

    lms.uzh.ch answers events from outside its own page scripts with the wrapped form.
    """
    stripped, wrapped = body.lstrip(), _WRAPPED.search(body)
    start = len(body) - len(stripped) if stripped.startswith("{") else wrapped and wrapped.end()
    try:
        commands = json.JSONDecoder().raw_decode(body, start)[0] if start is not None else None
    except json.JSONDecodeError:
        commands = None
    if not isinstance(commands, dict):
        msg = "OLAT did not answer the event with AJAX commands"
        raise OlatError(msg)
    return commands
