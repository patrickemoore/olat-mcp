"""The OLAT session, Fernet-encrypted in the student's own Firestore.

The Cloud Run service keeps the session here; ``olat-mcp login --to`` hands it to the
service over HTTPS (see :mod:`olat_mcp.storage.remote`). The Fernet key lives in Secret
Manager and reaches Cloud Run as an environment variable. Only ciphertext is ever stored in
Firestore.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from cryptography.fernet import Fernet, InvalidToken
from google.cloud import firestore

from olat_mcp.client.session import SessionState

if TYPE_CHECKING:
    from google.auth.credentials import Credentials

COLLECTION = "olat-mcp"
DOCUMENT = "session"


class FirestoreSessionStore:
    """A :class:`~olat_mcp.client.session.SessionStore` backed by one Firestore document."""

    def __init__(
        self,
        fernet_key: str,
        *,
        project: str | None = None,
        credentials: Credentials | None = None,
        client: firestore.Client | None = None,
    ) -> None:
        """Encrypt with ``fernet_key``; connect to ``project`` (default: the ambient one)."""
        self._fernet = Fernet(fernet_key)
        db = client or firestore.Client(project=project, credentials=credentials)
        self._doc = db.collection(COLLECTION).document(DOCUMENT)

    def load(self) -> SessionState | None:
        """Return the stored session, or None if there is none or the key has changed."""
        snapshot = self._doc.get()
        ciphertext = snapshot.get("ciphertext") if snapshot.exists else None
        if not ciphertext:
            return None
        try:
            return SessionState.from_json(self._fernet.decrypt(ciphertext).decode())
        except InvalidToken:
            return None

    def save(self, state: SessionState) -> None:
        """Encrypt ``state`` and replace the stored session."""
        ciphertext = self._fernet.encrypt(state.to_json().encode()).decode()
        self._doc.set({"ciphertext": ciphertext, "updated_at": firestore.SERVER_TIMESTAMP})

    def clear(self) -> None:
        """Delete the stored session."""
        self._doc.delete()
