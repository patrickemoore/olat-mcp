"""OAuth clients registered through dynamic client registration, kept in Firestore.

Clients must survive restarts, because Claude registers once and keeps its client id.
Public clients hold nothing secret; a client with a secret is stored encrypted.
"""

from __future__ import annotations

import re
import time
from typing import TYPE_CHECKING

from cryptography.fernet import Fernet, InvalidToken
from mcp.server.auth.provider import RegistrationError
from mcp.shared.auth import OAuthClientInformationFull

if TYPE_CHECKING:
    from collections.abc import Callable

    from google.cloud import firestore

COLLECTION = "olat-mcp-oauth-clients"
# Client ids come from the query string; anything else could address another document.
_SAFE_ID = re.compile(r"[A-Za-z0-9_-]{1,128}")
# Registration is open to anyone, so cap it: each one is a Firestore write and a cache entry.
MAX_REGISTRATIONS = 20
REGISTRATION_WINDOW = 60 * 60  # seconds
_BUSY = "too many new clients; try again later"


class ClientRegistry:
    """Registered clients in one Firestore collection, cached in memory."""

    def __init__(
        self,
        db: firestore.Client,
        fernet_key: str,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        """Store in ``db``; encrypt clients that have a secret with ``fernet_key``."""
        self._collection = db.collection(COLLECTION)
        self._fernet = Fernet(fernet_key)
        self._cache: dict[str, OAuthClientInformationFull] = {}
        self._clock = clock
        self._recent: list[float] = []

    def get(self, client_id: str) -> OAuthClientInformationFull | None:
        """Return the client, or None if unknown or stored under an older key."""
        if client_id in self._cache:
            return self._cache[client_id]
        if not _SAFE_ID.fullmatch(client_id):
            return None
        data = self._collection.document(client_id).get().to_dict()
        client = self._decode(data) if data else None
        if client is not None:
            self._cache[client_id] = client
        return client

    def register(self, client: OAuthClientInformationFull) -> None:
        """Store ``client`` under its id, replacing any earlier registration."""
        client_id = client.client_id or ""
        if not _SAFE_ID.fullmatch(client_id):
            msg = "client_id must be a short URL-safe string"
            raise ValueError(msg)
        self._throttle()
        text = client.model_dump_json()
        if client.client_secret:
            data = {"ciphertext": self._fernet.encrypt(text.encode()).decode()}
        else:
            data = {"json": text}
        self._collection.document(client_id).set(data)
        self._cache[client_id] = client

    def _throttle(self) -> None:
        now = self._clock()
        self._recent = [t for t in self._recent if now - t < REGISTRATION_WINDOW]
        if len(self._recent) >= MAX_REGISTRATIONS:
            raise RegistrationError(error="invalid_client_metadata", error_description=_BUSY)
        self._recent.append(now)

    def _decode(self, data: dict[str, str]) -> OAuthClientInformationFull | None:
        if "json" in data:
            return OAuthClientInformationFull.model_validate_json(data["json"])
        try:
            text = self._fernet.decrypt(data["ciphertext"])
        except InvalidToken:
            return None
        return OAuthClientInformationFull.model_validate_json(text)
