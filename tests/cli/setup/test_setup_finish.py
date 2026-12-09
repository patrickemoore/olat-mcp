from __future__ import annotations

from typing import TYPE_CHECKING

from olat_mcp import __version__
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
    assert (
        f'uvx --from "olat-mcp[login]=={__version__}"'
        ' olat-mcp login --to "https://s.run.app#ABCD-1234"\n'
    ) in out
    assert f"run: uvx olat-mcp=={__version__} setup" in out
    assert "click\nAdd, then Connect" in out
    assert "Claude on another browser: https://claude.ai/x" in out
    assert out.rstrip().endswith("Setup took 2m 05s.")
