from __future__ import annotations

import base64
from typing import TYPE_CHECKING, Any

import google.auth
from cryptography.fernet import Fernet
from firestore_fakes import FakeClient, FakeResponse
from google.cloud import firestore

from olat_mcp.client.session import Cookie, SessionState
from olat_mcp.storage import firestore as store_module
from olat_mcp.storage.firestore import FirestoreSessionStore

if TYPE_CHECKING:
    import pytest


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


def test_user_credentials_bill_the_students_project(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[dict[str, Any]] = []

    def default(**kwargs: Any) -> tuple[str, str]:  # noqa: ANN401
        calls.append(kwargs)
        return "creds", "ignored"

    monkeypatch.setattr(google.auth, "default", default)
    creds: object = store_module.user_credentials("my-proj")
    assert creds == "creds"
    assert calls == [{"scopes": store_module._SCOPES, "quota_project_id": "my-proj"}]  # noqa: SLF001


def test_fetch_session_key(monkeypatch: pytest.MonkeyPatch) -> None:
    requested: list[tuple[object, str]] = []
    payload = {"payload": {"data": base64.b64encode(KEY.encode()).decode()}}

    class Session:
        def __init__(self, credentials: object) -> None:
            self.credentials = credentials

        def get(self, url: str, timeout: int) -> FakeResponse:
            requested.append((self.credentials, url))
            return FakeResponse(payload) if timeout else FakeResponse({})

    monkeypatch.setattr(store_module, "AuthorizedSession", Session)
    assert store_module.fetch_session_key("my-proj", "creds") == KEY  # type: ignore[arg-type]
    url = "https://secretmanager.googleapis.com/v1/projects/my-proj/secrets/"
    assert requested == [("creds", url + "olat-mcp-session-key/versions/latest:access")]
