"""The OLAT session as data, and where it is stored.

A session is the set of cookies a browser got for lms.uzh.ch after the edu-ID sign-in.
It is plain data so it can move between the sign-in step (a browser on the student's
laptop) and wherever the client runs. Storage sits behind :class:`SessionStore` so the
local server can use the OS keychain and a cloud deployment its own secret store.
"""

from __future__ import annotations

import contextlib
import json
import secrets
from dataclasses import asdict, dataclass, field
from typing import Any, Protocol

import keyring
import keyring.errors

OLAT_HOST = "lms.uzh.ch"


@dataclass(frozen=True)
class Cookie:
    """One browser cookie."""

    name: str
    value: str
    domain: str = OLAT_HOST
    path: str = "/"


@dataclass
class SessionState:
    """Everything needed to resume an OLAT session."""

    cookies: list[Cookie]
    # OLAT keeps UI state per browser window. The client uses its own window id so it
    # never disturbs a tab the student has open with the same session.
    window_id: str = field(default_factory=lambda: str(secrets.randbelow(10**9) + 10**9))

    def to_json(self) -> str:
        """Serialise for storage or export."""
        return json.dumps(asdict(self))

    @classmethod
    def from_json(cls, data: str) -> SessionState:
        """Load from :meth:`to_json` output."""
        raw = json.loads(data)
        cookies = [Cookie(**c) for c in raw.pop("cookies")]
        return cls(cookies=cookies, **raw)

    @classmethod
    def from_browser_cookies(cls, cookies: list[dict[str, Any]]) -> SessionState:
        """Build from browser cookie dicts (Playwright, CDP), keeping only OLAT's own."""
        kept = [
            Cookie(str(c["name"]), str(c["value"]), str(c["domain"]).lstrip("."), str(c["path"]))
            for c in cookies
            if str(c.get("domain", "")).lstrip(".") == OLAT_HOST
        ]
        return cls(cookies=kept)


class SessionStore(Protocol):
    """Somewhere to keep one user's session."""

    def load(self) -> SessionState | None:
        """Return the stored session, or None."""
        ...

    def save(self, state: SessionState) -> None:
        """Store ``state``, replacing any previous one."""
        ...

    def clear(self) -> None:
        """Forget the stored session."""
        ...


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


class KeyringSessionStore:
    """Keeps the session in the OS keychain (Windows Credential Manager, macOS Keychain)."""

    SERVICE = "olat-mcp"

    def __init__(self, account: str = "session") -> None:
        """Use the keychain entry ``olat-mcp``/``account``."""
        self._account = account

    def load(self) -> SessionState | None:
        """Read the session from the keychain."""
        data = keyring.get_password(self.SERVICE, self._account)
        return SessionState.from_json(data) if data else None

    def save(self, state: SessionState) -> None:
        """Write the session to the keychain."""
        keyring.set_password(self.SERVICE, self._account, state.to_json())

    def clear(self) -> None:
        """Delete the keychain entry, if there is one."""
        with contextlib.suppress(keyring.errors.PasswordDeleteError):
            keyring.delete_password(self.SERVICE, self._account)
