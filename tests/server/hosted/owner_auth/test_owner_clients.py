from __future__ import annotations

import pytest
from cryptography.fernet import Fernet
from mcp.shared.auth import OAuthClientInformationFull
from owner_fakes import KEY, REDIRECT, FakeFirestore

from olat_mcp.server.hosted.owner_auth.clients import ClientRegistry

SECRET = "s3cret-value"  # noqa: S105 - a test value


def client(client_id: str = "abc-123", secret: str | None = None) -> OAuthClientInformationFull:
    return OAuthClientInformationFull.model_validate(
        {"client_id": client_id, "client_secret": secret, "redirect_uris": [REDIRECT]}
    )


def test_public_client_is_stored_as_json_and_survives_restart() -> None:
    db = FakeFirestore()
    ClientRegistry(db, KEY).register(client())  # type: ignore[arg-type]
    assert db.collections == ["olat-mcp-oauth-clients"]
    assert set(db.docs["abc-123"].data or {}) == {"json"}
    assert ClientRegistry(db, KEY).get("abc-123") == client()  # type: ignore[arg-type]


def test_client_with_secret_is_encrypted() -> None:
    db = FakeFirestore()
    registry = ClientRegistry(db, KEY)  # type: ignore[arg-type]
    registry.register(client(secret=SECRET))
    data = db.docs["abc-123"].data or {}
    assert set(data) == {"ciphertext"}
    assert SECRET not in data["ciphertext"]
    assert registry.get("abc-123") == client(secret=SECRET)  # from the cache
    fresh = ClientRegistry(db, KEY)  # type: ignore[arg-type]
    assert fresh.get("abc-123") == client(secret=SECRET)
    rotated = ClientRegistry(db, Fernet.generate_key().decode())  # type: ignore[arg-type]
    assert rotated.get("abc-123") is None


def test_unknown_or_unsafe_ids() -> None:
    db = FakeFirestore()
    registry = ClientRegistry(db, KEY)  # type: ignore[arg-type]
    assert registry.get("nobody") is None
    assert registry.get("../olat-mcp/session") is None
    assert "../olat-mcp/session" not in db.docs
    with pytest.raises(ValueError, match="URL-safe"):
        registry.register(client("a/b"))
