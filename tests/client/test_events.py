import pytest

from olat_mcp.client.errors import ReadOnlyViolationError
from olat_mcp.client.events import (
    ComponentEvent,
    FormEvent,
    assert_read_only,
    js_args,
    parse_event,
)


def test_parses_form_event() -> None:
    event = parse_event(
        "o_ffXHREvent('ofo_1','ofo_1_dispatchuri','o_fi2','ofo_1_eventval','2',"
        "true,true,false,true,'download','4'); return false;"
    )
    assert event == FormEvent("ofo_1", "o_fi2", "2", {"download": "4"})


def test_parses_component_event_with_escapes_and_trailing_comma() -> None:
    event = parse_event(
        "this.classList.add('x');o_XHREvent(\"/auth/9:1/\",true,true,'cid','it\\'s','taid','2',);"
    )
    assert event == ComponentEvent("/auth/9:1/", {"cid": "it's", "taid": "2"})


@pytest.mark.parametrize("source", [None, "", "alert(1)", "o_ffXHREvent('a','b')"])
def test_ignores_non_events(source: str | None) -> None:
    assert parse_event(source) is None


def test_js_args_missing_function() -> None:
    assert js_args("foo()", "bar") is None


@pytest.mark.parametrize(
    "event",
    [
        FormEvent("f", "u", "2", {"download": "3", "_csrf": "x"}),
        FormEvent("f", "u", "2", {"select": "0"}),
        FormEvent("f", "u", "2", {"tab": "Closed"}),
        ComponentEvent("/auth/1/", {"taid": "2"}),
    ],
)
def test_allows_view_events(event: FormEvent | ComponentEvent) -> None:
    assert_read_only(event)


@pytest.mark.parametrize(
    "event",
    [
        FormEvent("f", "u", "2", {"delete": "3"}),
        FormEvent("f", "u", "2", {"download": "3", "delete": "1"}),
        FormEvent("f", "u", "2", {"download": "../x"}),
        FormEvent("f", "u", "2", {"tab": "Search"}),
        ComponentEvent("/auth/1/", {"cid": "logout"}),
        ComponentEvent("/auth/1/", {"taid": "x"}),
    ],
)
def test_blocks_everything_else(event: FormEvent | ComponentEvent) -> None:
    with pytest.raises(ReadOnlyViolationError):
        assert_read_only(event)
