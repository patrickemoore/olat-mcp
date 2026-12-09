"""Stateless sealed values: encrypted, authenticated, expiring JSON.

Codes and tokens carry their own claims, so the server needs no token database. The
``kind`` claim stops a value issued for one step being replayed at another.
"""

from __future__ import annotations

import json
import secrets
import time
from typing import TYPE_CHECKING, Any, Literal

from cryptography.fernet import Fernet, InvalidToken

if TYPE_CHECKING:
    from collections.abc import Callable

type Kind = Literal["request", "code", "access", "refresh", "ticket", "browser"]
TTL: dict[Kind, int] = {
    "request": 10 * 60,
    "code": 5 * 60,
    "access": 60 * 60,
    "refresh": 30 * 24 * 60 * 60,
    "ticket": 2 * 60,
    "browser": 90 * 24 * 60 * 60,
}


class Sealer:
    """Seals and opens claims with one Fernet key and a clock."""

    def __init__(self, key: str, clock: Callable[[], float] = time.time) -> None:
        """Seal with ``key``; ``clock`` is injectable so tests can travel in time."""
        self._fernet = Fernet(key)
        self.clock = clock

    def seal(self, kind: Kind, claims: dict[str, Any]) -> str:
        """Return a sealed value of ``kind`` that expires after ``TTL[kind]`` seconds."""
        now = int(self.clock())
        body = {**claims, "kind": kind, "jti": secrets.token_urlsafe(16), "exp": now + TTL[kind]}
        return self._fernet.encrypt_at_time(json.dumps(body).encode(), now).decode()

    def unseal(self, kind: Kind, value: str) -> dict[str, Any] | None:
        """Return the claims, or None if ``value`` is forged, expired or of another kind."""
        try:
            raw = self._fernet.decrypt_at_time(value.encode(), TTL[kind], int(self.clock()))
        except (InvalidToken, ValueError):
            return None
        body: dict[str, Any] = json.loads(raw)
        return body if body.get("kind") == kind else None
