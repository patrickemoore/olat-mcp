"""A session store in the OS keychain (Windows Credential Manager, macOS Keychain)."""

from __future__ import annotations

import contextlib

import keyring
import keyring.errors

from olat_mcp.client.session import SessionState


class KeychainSessionStore:
    """Keeps the session in the OS keychain (Windows Credential Manager, macOS Keychain)."""

    SERVICE = "olat-mcp"

    def __init__(self, account: str = "session") -> None:
        """Use the keychain entry ``olat-mcp``/``account``."""
        self._account = account

    def load(self) -> SessionState | None:
        """Read the session from the keychain."""
        data = keyring.get_password(self.SERVICE, self._account)
        return SessionState.from_json(data) if data else None

    def save(self, state: SessionState) -> None:
        """Write the session to the keychain."""
        keyring.set_password(self.SERVICE, self._account, state.to_json())

    def clear(self) -> None:
        """Delete the keychain entry, if there is one."""
        with contextlib.suppress(keyring.errors.PasswordDeleteError):
            keyring.delete_password(self.SERVICE, self._account)
