from collections.abc import Iterator

import keyring
import pytest
from keyring.backend import KeyringBackend
from keyring.errors import PasswordDeleteError

from olat_mcp.client.session import Cookie, SessionState
from olat_mcp.storage.keychain import KeychainSessionStore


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


@pytest.fixture
def fake_keyring() -> Iterator[FakeKeyring]:
    previous = keyring.get_keyring()
    backend = FakeKeyring()
    keyring.set_keyring(backend)
    yield backend
    keyring.set_keyring(previous)


def test_keychain_store(fake_keyring: FakeKeyring) -> None:
    store = KeychainSessionStore()
    assert store.load() is None
    state = SessionState([Cookie("JSESSIONID", "abc")])
    store.save(state)
    assert ("olat-mcp", "session") in fake_keyring.data
    assert store.load() == state
    store.clear()
    store.clear()
    assert store.load() is None
