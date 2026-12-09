from __future__ import annotations

from cryptography.fernet import Fernet
from firestore_fakes import FakeClient
from google.cloud import firestore

from olat_mcp.client.session import Cookie, SessionState
from olat_mcp.storage.firestore import FirestoreSessionStore

KEY = Fernet.generate_key().decode()
STATE = SessionState([Cookie("JSESSIONID", "secret-cookie")], window_id="42")


def store(client: FakeClient, key: str = KEY) -> FirestoreSessionStore:
    return FirestoreSessionStore(key, client=client)  # type: ignore[arg-type]


def test_round_trip_stores_only_ciphertext() -> None:
    client = FakeClient()
    sessions = store(client)
    assert sessions.load() is None
    sessions.save(STATE)
    assert client.path == ["olat-mcp", "session"]
    assert client.doc.data is not None
    assert set(client.doc.data) == {"ciphertext", "updated_at"}
    assert "secret-cookie" not in client.doc.data["ciphertext"]
    assert client.doc.data["updated_at"] is firestore.SERVER_TIMESTAMP
    assert sessions.load() == STATE


def test_clear() -> None:
    client = FakeClient()
    sessions = store(client)
    sessions.save(STATE)
    sessions.clear()
    assert client.doc.data is None
    assert sessions.load() is None


def test_wrong_key_or_empty_document_reads_as_no_session() -> None:
    client = FakeClient()
    store(client).save(STATE)
    assert store(client, Fernet.generate_key().decode()).load() is None
    client.doc.data = {"ciphertext": ""}
    assert store(client).load() is None
