"""First-seen dates for the changes tool in the student's own Firestore (Cloud Run)."""

from __future__ import annotations

from typing import TYPE_CHECKING

from olat_mcp.storage.firestore import COLLECTION

if TYPE_CHECKING:
    from google.cloud import firestore

DOCUMENT = "seen"


class FirestoreSeenStore:
    """A :class:`~olat_mcp.storage.seen.SeenStore` in one Firestore document (hashes only)."""

    def __init__(self, client: firestore.Client) -> None:
        """Use ``client``'s database."""
        self._doc = client.collection(COLLECTION).document(DOCUMENT)

    def load(self) -> dict[str, str]:
        """The stored dates, empty if there are none."""
        snapshot = self._doc.get()
        seen = snapshot.get("seen") if snapshot.exists else None
        return {str(k): str(v) for k, v in (seen or {}).items()}

    def save(self, seen: dict[str, str]) -> None:
        """Replace the stored dates."""
        self._doc.set({"seen": seen})
