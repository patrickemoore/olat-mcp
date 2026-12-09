from __future__ import annotations

import keyring
import pytest
from cryptography.fernet import Fernet

from olat_mcp.cli import login
from olat_mcp.client.session import Cookie, SessionState
from olat_mcp.storage import firestore
from olat_mcp.storage.keychain import KeychainSessionStore
from olat_mcp.storage.memory import MemorySessionStore

STATE = SessionState([Cookie("JSESSIONID", "abc")], window_id="7")


@pytest.fixture
def memory(monkeypatch: pytest.MonkeyPatch) -> MemorySessionStore:
    store = MemorySessionStore()
    monkeypatch.setattr(login, "open_store", lambda project: (store, f"store for {project}"))
    return store


def test_login_saves_the_verified_session(
    monkeypatch: pytest.MonkeyPatch, memory: MemorySessionStore, capsys: pytest.CaptureFixture[str]
) -> None:
    async def capture(wait_seconds: float) -> SessionState:
        assert wait_seconds == 30
        return SessionState([Cookie("JSESSIONID", "raw")])

    async def verify(state: SessionState) -> SessionState:
        assert state.cookies[0].value == "raw"
        return STATE

    monkeypatch.setattr(login, "capture_session", capture)
    monkeypatch.setattr(login, "verify", verify)
    assert login.login("p", 30) == 0
    assert memory.load() == STATE
    assert "saved to store for p" in capsys.readouterr().err


def test_logout(memory: MemorySessionStore, capsys: pytest.CaptureFixture[str]) -> None:
    memory.save(STATE)
    assert login.logout(None) == 0
    assert memory.load() is None
    assert "deleted from store for None" in capsys.readouterr().err


def test_open_store_defaults_to_the_keychain(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(keyring, "get_password", lambda *_: None)
    store, where = login.open_store(None)
    assert isinstance(store, KeychainSessionStore)
    assert "keychain" in where


def test_open_store_uses_the_students_project(monkeypatch: pytest.MonkeyPatch) -> None:
    key = Fernet.generate_key().decode()
    built: list[tuple[str, str | None, object]] = []

    class Store:
        def __init__(self, k: str, *, project: str | None, credentials: object) -> None:
            built.append((k, project, credentials))

    monkeypatch.setattr(firestore, "user_credentials", lambda project: f"creds:{project}")
    monkeypatch.setattr(firestore, "fetch_session_key", lambda _project, _creds: key)
    monkeypatch.setattr(firestore, "FirestoreSessionStore", Store)
    store, where = login.open_store("my-proj")
    assert isinstance(store, Store)
    assert built == [(key, "my-proj", "creds:my-proj")]
    assert where == "Firestore in my-proj, encrypted"
