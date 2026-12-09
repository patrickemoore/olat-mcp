from __future__ import annotations

from pathlib import Path
from typing import TYPE_CHECKING

from olat_mcp.cli.setup import state

if TYPE_CHECKING:
    import pytest


def test_round_trip_under_xdg(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path / "config"))
    monkeypatch.setenv("XDG_CACHE_HOME", str(tmp_path / "cache"))
    assert state.load() == {}
    state.save({"project": "olat-mcp-abc123"})
    assert state.load() == {"project": "olat-mcp-abc123"}
    assert state.state_file() == tmp_path / "config" / "olat-mcp" / "setup.json"
    assert state.cache_dir() == tmp_path / "cache" / "olat-mcp"


def test_defaults_to_home(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("XDG_CONFIG_HOME", raising=False)
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    assert state.state_file() == tmp_path / ".config" / "olat-mcp" / "setup.json"


def test_ignores_bad_files(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path))
    state.state_file().parent.mkdir(parents=True)
    state.state_file().write_text("[1]", encoding="utf-8")
    assert state.load() == {}
    state.state_file().write_text("{", encoding="utf-8")
    assert state.load() == {}
