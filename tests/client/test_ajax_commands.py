import pytest
from helpers import fixture

from olat_mcp.client.ajax import command_redirect, parse_commands
from olat_mcp.client.errors import OlatError


def test_plain_json() -> None:
    assert parse_commands(' {"cmds": []}') == {"cmds": []}


def test_wrapped_in_html() -> None:
    commands = parse_commands(fixture("wrapped.html"))
    assert command_redirect(commands) == "/m/0a1b2c3d/"
    assert commands["documentTitle"] == "Example; {not the end}"


@pytest.mark.parametrize("body", ["<html>oops</html>", "<script>var r = 5;</script>", "{oops"])
def test_not_commands(body: str) -> None:
    with pytest.raises(OlatError, match="AJAX"):
        parse_commands(body)
