from __future__ import annotations

from typing import TYPE_CHECKING

from olat_mcp.cli.setup import finish

if TYPE_CHECKING:
    import pytest

OUTPUTS = {
    "service_url": "https://s.run.app",
    "mcp_url": "https://s.run.app/mcp",
    "claude_connector_link": "https://claude.ai/x",
    "owner_code": "ABCD-1234",
}


def test_duration() -> None:
    assert finish.duration(42.4) == "42s"
    assert finish.duration(187) == "3m 07s"


def test_finish_text(capsys: pytest.CaptureFixture[str]) -> None:
    finish.show(OUTPUTS, 125)
    out = capsys.readouterr().out
    assert "Your owner code: ABCD-1234\n(keep it private" in out
    assert (
        'uvx --from "olat-mcp[login] @ https://github.com/patrickemoore/olat-mcp/archive/refs/heads/main.tar.gz"'
        " olat-mcp login --to https://s.run.app\n"
    ) in out
    assert "click Add, then Connect, and enter the owner code:\n  https://claude.ai/x" in out
    assert out.rstrip().endswith("Setup took 2m 05s.")
