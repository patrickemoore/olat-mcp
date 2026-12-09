from __future__ import annotations

import keyring
import pytest
from helpers import fake_sign_in

from olat_mcp.cli import login, owner_code
from olat_mcp.client.session import Cookie, SessionState
from olat_mcp.storage.keychain import KeychainSessionStore
from olat_mcp.storage.memory import MemorySessionStore
from olat_mcp.storage.remote import RemoteSessionStore

STATE = SessionState([Cookie("JSESSIONID", "abc")], window_id="7")
URL = "https://olat-mcp-1.europe-west6.run.app"


@pytest.fixture
def memory(monkeypatch: pytest.MonkeyPatch) -> MemorySessionStore:
    store = MemorySessionStore()
    monkeypatch.setattr(login, "open_store", lambda to: (store, f"store for {to}"))
    return store


def test_login_saves_the_verified_session(
    monkeypatch: pytest.MonkeyPatch, memory: MemorySessionStore, capsys: pytest.CaptureFixture[str]
) -> None:
    fake_sign_in(monkeypatch)
    assert login.login("u", 30) == 0
    assert memory.load() == STATE
    assert "saved to store for u" in capsys.readouterr().err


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


def test_open_store_takes_the_owner_code_from_the_environment(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv(owner_code.ENV, "from-env")
    store, where = login.open_store(URL + "/mcp")
    assert isinstance(store, RemoteSessionStore)
    assert (store.url, store.owner_code) == (URL, "from-env")
    assert where == f"your instance at {URL}"
