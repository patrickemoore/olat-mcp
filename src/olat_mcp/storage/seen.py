"""Where the changes tool remembers when it first saw each file and menu entry.

Only short hashes of item names and dates are kept, never course content. Each store maps
``hash -> ISO date``; :mod:`olat_mcp.server.changes.tracker` decides what goes in.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Protocol


class SeenStore(Protocol):
    """Somewhere to keep the first-seen dates."""

    def load(self) -> dict[str, str]:
        """The stored dates, empty if there are none."""
        ...

    def save(self, seen: dict[str, str]) -> None:
        """Replace the stored dates."""
        ...


class MemorySeenStore:
    """Keeps the dates for as long as the process runs."""

    def __init__(self) -> None:
        """Start empty."""
        self._seen: dict[str, str] = {}

    def load(self) -> dict[str, str]:
        """The dates seen so far."""
        return dict(self._seen)

    def save(self, seen: dict[str, str]) -> None:
        """Replace the dates."""
        self._seen = dict(seen)


class FileSeenStore:
    """Keeps the dates in a JSON file, by default ``~/.olat-mcp/seen.json``."""

    def __init__(self, path: Path | None = None) -> None:
        """Use ``path``."""
        self._path = path or Path.home() / ".olat-mcp" / "seen.json"

    def load(self) -> dict[str, str]:
        """Read the file; empty if it is missing or unreadable."""
        try:
            data = json.loads(self._path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}
        return {str(k): str(v) for k, v in data.items()} if isinstance(data, dict) else {}

    def save(self, seen: dict[str, str]) -> None:
        """Write the file, creating its folder."""
        self._path.parent.mkdir(parents=True, exist_ok=True)
        self._path.write_text(json.dumps(seen, sort_keys=True), encoding="utf-8")
