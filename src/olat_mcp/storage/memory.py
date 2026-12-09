"""A session store that keeps the session in memory only (tests, one-off scripts)."""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from olat_mcp.client.session import SessionState


class MemorySessionStore:
    """Keeps the session in memory only (tests, one-off scripts)."""

    def __init__(self, state: SessionState | None = None) -> None:
        """Start with ``state``, if given."""
        self._state = state

    def load(self) -> SessionState | None:
        """Return the session."""
        return self._state

    def save(self, state: SessionState) -> None:
        """Replace the session."""
        self._state = state

    def clear(self) -> None:
        """Drop the session."""
        self._state = None
