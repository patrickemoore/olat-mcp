from collections.abc import Iterator

import keyring
import pytest
from keyring.backend import KeyringBackend
from keyring.errors import PasswordDeleteError

from olat_mcp.olat.session import (
    Cookie,
    KeyringSessionStore,
    MemorySessionStore,
    SessionState,
)


class FakeKeyring(KeyringBackend):
    def __init__(self) -> None:
        self.data: dict[tuple[str, str], str] = {}

    def get_password(self, service: str, username: str) -> str | None:
        return self.data.get((service, username))

    def set_password(self, service: str, username: str, password: str) -> None:
        self.data[(service, username)] = password

    def delete_password(self, service: str, username: str) -> None:
        if (service, username) not in self.data:
            raise PasswordDeleteError
        del self.data[(service, username)]


def test_round_trip() -> None:
    state = SessionState([Cookie("JSESSIONID", "abc")])
    again = SessionState.from_json(state.to_json())
    assert again == state
    assert state.window_id.isdigit()


def test_from_browser_cookies_keeps_only_olat() -> None:
    state = SessionState.from_browser_cookies(
        [
            {"name": "JSESSIONID", "value": "s", "domain": "lms.uzh.ch", "path": "/"},
            {"name": "_shibsession", "value": "e", "domain": ".eduid.ch", "path": "/"},
            {"name": "x", "value": "y", "domain": ".lms.uzh.ch", "path": "/auth"},
        ]
    )
    assert state.cookies == [Cookie("JSESSIONID", "s"), Cookie("x", "y", path="/auth")]


def test_memory_store() -> None:
    store = MemorySessionStore()
    assert store.load() is None
    state = SessionState([])
    store.save(state)
    assert store.load() is state
    store.clear()
    assert store.load() is None


@pytest.fixture
def fake_keyring() -> Iterator[FakeKeyring]:
    previous = keyring.get_keyring()
    backend = FakeKeyring()
    keyring.set_keyring(backend)
    yield backend
    keyring.set_keyring(previous)


def test_keyring_store(fake_keyring: FakeKeyring) -> None:
    store = KeyringSessionStore()
    assert store.load() is None
    state = SessionState([Cookie("JSESSIONID", "abc")])
    store.save(state)
    assert ("olat-mcp", "session") in fake_keyring.data
    assert store.load() == state
    store.clear()
    store.clear()
    assert store.load() is None
