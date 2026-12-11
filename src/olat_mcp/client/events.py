"""OLAT UI events and the read-only allow-list.

OpenOLAT renders most clicks as ``o_XHREvent(...)`` or ``o_ffXHREvent(...)`` calls in
``onclick``/``href`` attributes. The client never fires arbitrary events: each one is
checked against a short allow-list of events that only change what is displayed.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from olat_mcp.client.errors import ReadOnlyViolationError

_TOKEN = re.compile(r"\s*(?:'((?:[^'\\]|\\.)*)'|\"((?:[^\"\\]|\\.)*)\"|([^,()'\"\s]+))\s*([,)])")
_ESCAPE = re.compile(r"\\(.)")


def js_args(source: str, function: str) -> list[str] | None:
    """Return the arguments of the first ``function(...)`` call in ``source`` as strings."""
    start = source.find(f"{function}(")
    if start < 0:
        return None
    pos = start + len(function) + 1
    args: list[str] = []
    while match := _TOKEN.match(source, pos):
        single, double, bare, end = match.groups()
        quoted = single if single is not None else double
        args.append(_ESCAPE.sub(r"\1", quoted) if quoted is not None else bare)
        pos = match.end()
        if end == ")":
            break
    return args


@dataclass(frozen=True, slots=True)
class FormEvent:
    """A flexi-form event (``o_ffXHREvent``), posted to the form's action URL."""

    form_id: str
    dispatch_uri: str
    dispatch_event: str
    params: dict[str, str] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class ComponentEvent:
    """A component event (``o_XHREvent``), posted to a component URL."""

    url: str
    params: dict[str, str] = field(default_factory=dict)


def _pairs(values: list[str]) -> dict[str, str]:
    return {values[i]: values[i + 1] for i in range(0, len(values) - 1, 2)}


def parse_event(source: str | None) -> FormEvent | ComponentEvent | None:
    """Parse an ``onclick``/``href`` attribute into an event, if it holds one."""
    if not source:
        return None
    form = js_args(source, "o_ffXHREvent")
    if form is not None and len(form) >= 5:  # noqa: PLR2004 - fixed positional arguments
        return FormEvent(form[0], form[2], form[4], _pairs(form[9:]))
    component = js_args(source, "o_XHREvent")
    if component:
        return ComponentEvent(component[0], _pairs(component[3:]))
    return None


_DIGITS = re.compile(r"^\d+$")
# Each entry: the one parameter the event carries and a pattern for its value.
_ALLOWED_FORM_EVENTS: dict[str, re.Pattern[str]] = {
    "download": _DIGITS,  # download button of a folder row
    "select": _DIGITS,  # open a forum thread from the thread table
    "tab": re.compile(r"^(My|Closed|Favorits)$"),  # tabs on the course list
}
_ALLOWED_COMPONENT_EVENTS: dict[str, re.Pattern[str]] = {
    "taid": _DIGITS,  # tabs on the subscriptions page (to show the personal RSS feed URL)
    "cid": re.compile(r"^run\.download$"),  # download button of a document node
}


def assert_read_only(event: FormEvent | ComponentEvent) -> None:
    """Raise unless ``event`` is on the read-only allow-list."""
    component = isinstance(event, ComponentEvent)
    allowed = _ALLOWED_COMPONENT_EVENTS if component else _ALLOWED_FORM_EVENTS
    params = {k: v for k, v in event.params.items() if k != "_csrf"}
    if len(params) == 1:
        ((key, value),) = params.items()
        pattern = allowed.get(key)
        if pattern and pattern.match(value):
            return
    kind = "component" if component else "form"
    msg = f"{kind} event {sorted(params)} is not on the read-only allow-list"
    raise ReadOnlyViolationError(msg)
