"""The OLAT session as data, and where it is stored.

A session is the set of cookies a browser got for lms.uzh.ch after the edu-ID sign-in.
It is plain data so it can move between the sign-in step (a browser on the student's
laptop) and wherever the client runs. Where it is kept is up to :mod:`olat_mcp.client.stores`.
"""

from __future__ import annotations

import json
import secrets
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from typing import Any, Protocol

import httpx

OLAT_HOST = "lms.uzh.ch"


@dataclass(frozen=True, slots=True)
class Cookie:
    """One browser cookie."""

    name: str
    value: str
    domain: str = OLAT_HOST
    path: str = "/"


@dataclass(slots=True)
class SessionState:
    """Everything needed to resume an OLAT session."""

    cookies: list[Cookie]
    # OLAT keeps UI state per browser window. The client uses its own window id so it
    # never disturbs a tab the student has open with the same session.
    window_id: str = field(default_factory=lambda: str(secrets.randbelow(10**9) + 10**9))
    # When the student signed in with edu-ID (ISO 8601), if known.
    signed_in_at: str | None = None

    def to_json(self) -> str:
        """Serialise for storage or export."""
        return json.dumps(asdict(self))

    @classmethod
    def from_json(cls, data: str) -> SessionState:
        """Load from :meth:`to_json` output."""
        raw = json.loads(data)
        cookies = [Cookie(**c) for c in raw.pop("cookies")]
        return cls(cookies=cookies, **raw)

    def jar(self) -> httpx.Cookies:
        """The cookies in the form httpx takes."""
        jar = httpx.Cookies()
        for c in self.cookies:
            jar.set(c.name, c.value, domain=c.domain, path=c.path)
        return jar

    def update(self, jar: httpx.Cookies) -> None:
        """Take over the cookies from ``jar``, which OLAT may have refreshed."""
        self.cookies = [Cookie(c.name, c.value or "", c.domain, c.path) for c in jar.jar]

    @classmethod
    def from_browser_cookies(cls, cookies: list[dict[str, Any]]) -> SessionState:
        """Build from browser cookie dicts (Playwright, CDP), keeping only OLAT's own."""
        kept = [
            Cookie(str(c["name"]), str(c["value"]), str(c["domain"]).lstrip("."), str(c["path"]))
            for c in cookies
            if str(c.get("domain", "")).lstrip(".") == OLAT_HOST
        ]
        return cls(cookies=kept, signed_in_at=datetime.now(UTC).isoformat(timespec="seconds"))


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
