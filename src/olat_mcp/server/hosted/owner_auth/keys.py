"""Per-purpose Fernet keys derived from the one session key."""

from __future__ import annotations

import base64

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

TOKENS = b"olat-mcp oauth tokens"
CLIENTS = b"olat-mcp oauth clients"


def derive_key(session_key: str, info: bytes) -> str:
    """Return a Fernet key for the purpose named by ``info``.

    The student manages a single secret. Deriving one key per purpose keeps a value sealed
    for one use from ever opening under another, e.g. an OAuth token as the OLAT session.
    """
    master = base64.urlsafe_b64decode(session_key)
    hkdf = HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=info)
    return base64.urlsafe_b64encode(hkdf.derive(master)).decode()
