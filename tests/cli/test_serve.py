from __future__ import annotations

from typing import TYPE_CHECKING

from fastmcp import FastMCP

from olat_mcp.__main__ import main
from olat_mcp.server import hosted

if TYPE_CHECKING:
    from pathlib import Path

    import pytest


def test_serve_needs_a_command(capsys: pytest.CaptureFixture[str]) -> None:
    assert main([]) == 2
    assert "serve" in capsys.readouterr().err


def test_serve_runs_stdio_with_downloads(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    runs: list[tuple[set[str], dict[str, object]]] = []

    async def tool_names(server: FastMCP) -> set[str]:
        return {t.name for t in await server.list_tools()}

    def fake_run(self: FastMCP, **kwargs: object) -> None:
        import asyncio  # noqa: PLC0415

        runs.append((asyncio.run(tool_names(self)), kwargs))

    monkeypatch.setenv("HOME", str(tmp_path))
    monkeypatch.setenv("USERPROFILE", str(tmp_path))
    monkeypatch.setattr(FastMCP, "run", fake_run)
    assert main(["serve"]) == 0
    assert "download_file" in runs[0][0]
    assert runs[0][1] == {"show_banner": False}


def test_serve_http_runs_the_hosted_server(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[str] = []
    monkeypatch.setattr(hosted, "run", lambda: calls.append("hosted"))
    assert main(["serve", "--http"]) == 0
    assert calls == ["hosted"]
