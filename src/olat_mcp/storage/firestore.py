"""The OLAT session, Fernet-encrypted in the student's own Firestore.

The Cloud Run service reads the session from here, and ``olat-mcp login --project`` writes
it from the student's laptop with their own Google credentials. The Fernet key lives in
Secret Manager; Cloud Run gets it as an environment variable, the laptop reads it with
:func:`fetch_session_key`. Only ciphertext is ever stored in Firestore.
"""

from __future__ import annotations

import base64
from typing import TYPE_CHECKING

import google.auth
from cryptography.fernet import Fernet, InvalidToken
from google.auth.transport.requests import AuthorizedSession
from google.cloud import firestore

from olat_mcp.client.session import SessionState

if TYPE_CHECKING:
    from google.auth.credentials import Credentials

COLLECTION = "olat-mcp"
DOCUMENT = "session"
KEY_NAME = "olat-mcp-session-key"  # Secret Manager secret id
_SCOPES = ["https://www.googleapis.com/auth/cloud-platform"]
_KEY_URL = "https://secretmanager.googleapis.com/v1/projects/{project}/secrets/{secret}/versions/latest:access"


def user_credentials(project: str) -> Credentials:
    """Application-default credentials of the person at the keyboard, billed to ``project``.

    User credentials need a quota project, otherwise Google bills the calls to the gcloud
    CLI's own project, where the APIs are not enabled.
    """
    credentials, _ = google.auth.default(scopes=_SCOPES, quota_project_id=project)
    return credentials


def fetch_session_key(project: str, credentials: Credentials) -> str:
    """Read the Fernet key from Secret Manager in ``project``."""
    session = AuthorizedSession(credentials)  # type: ignore[no-untyped-call]
    response = session.get(_KEY_URL.format(project=project, secret=KEY_NAME), timeout=30)
    response.raise_for_status()
    data: str = response.json()["payload"]["data"]
    # Secret Manager returns the payload base64-encoded; the payload itself is the key.
    return base64.b64decode(data).decode()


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
