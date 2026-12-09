"""Where setup remembers the project between runs and keeps its downloads."""

from __future__ import annotations

import json
import os
from pathlib import Path


def _xdg(variable: str, default: str) -> Path:
    return Path(os.environ.get(variable) or Path.home() / default) / "olat-mcp"


def cache_dir() -> Path:
    """The download cache: ``$XDG_CACHE_HOME/olat-mcp``."""
    return _xdg("XDG_CACHE_HOME", ".cache")


def state_file() -> Path:
    """The remembered settings: ``$XDG_CONFIG_HOME/olat-mcp/setup.json``."""
    return _xdg("XDG_CONFIG_HOME", ".config") / "setup.json"


def load() -> dict[str, str]:
    """Return the remembered settings, or an empty dict."""
    try:
        data = json.loads(state_file().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return {str(k): str(v) for k, v in data.items()} if isinstance(data, dict) else {}


def save(data: dict[str, str]) -> None:
    """Remember ``data``."""
    path = state_file()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
