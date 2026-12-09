"""``olat-mcp login`` and ``logout``: get a fresh OLAT session into the right store.

The session goes to the OS keychain, or with ``--to URL`` to the student's own instance,
authorised by the owner code that ``olat-mcp setup`` printed (see
:mod:`olat_mcp.storage.remote`).
"""

from __future__ import annotations

import asyncio
import getpass
import sys
import webbrowser
from typing import TYPE_CHECKING

from olat_mcp.cli import owner_code as code
from olat_mcp.client.auth.browser import capture_session
from olat_mcp.client.auth.verify import verify
from olat_mcp.storage import remote

if TYPE_CHECKING:
    from collections.abc import Callable

    from olat_mcp.client.session import SessionState, SessionStore

ATTEMPTS = 3


async def sign_in(wait_seconds: float) -> SessionState:
    """Run the browser sign-in and return the verified OLAT session."""
    return await verify(await capture_session(wait_seconds))


def open_store(to: str | None) -> tuple[SessionStore, str]:
    """Return the store for instance URL ``to`` (keychain if None) and a description of it."""
    if to is None:
        from olat_mcp.storage.keychain import KeychainSessionStore  # noqa: PLC0415

        return KeychainSessionStore(), "this computer's keychain"
    url = remote.service_url(to)
    return remote.RemoteSessionStore(url, code.owner_code(to)), f"your instance at {url}"


def with_retries(store: SessionStore, use: Callable[[SessionStore], None]) -> None:
    """Run ``use(store)``; if the owner code is wrong, ask for it again, up to 3 times."""
    for _ in range(ATTEMPTS - 1):
        try:
            use(store)
        except remote.WrongOwnerCodeError:
            if not isinstance(store, remote.RemoteSessionStore):
                raise
            sys.stderr.write("That owner code is wrong. Enter it again.\n")
            store.owner_code = getpass.getpass(code.PROMPT)
        else:
            return
    use(store)


def login(to: str | None, wait_seconds: float) -> int:
    """Sign in and save the session; returns the exit code."""
    # Open the store first, so the owner code is asked for before the browser opens.
    store, where = open_store(to)
    sys.stderr.write("A browser window opens on lms.uzh.ch. Sign in with edu-ID there.\n")
    state = asyncio.run(sign_in(wait_seconds))
    with_retries(store, lambda s: s.save(state))
    sys.stderr.write(f"Signed in. OLAT session saved to {where}.\n")
    if isinstance(store, remote.RemoteSessionStore):
        open_claude(store)
    return 0


def open_claude(store: remote.RemoteSessionStore) -> None:
    """Open Claude's connector dialog in a browser that the instance will know as yours."""
    try:
        link = store.pair()
    except RuntimeError:
        return  # an older instance without /pair: the setup's "Add to Claude" link still works
    if webbrowser.open(link):
        sys.stderr.write("Your browser now opens Claude: click Add, then Connect.\n")
    else:
        sys.stderr.write(f"To connect Claude, open this link within 2 minutes:\n  {link}\n")


def logout(to: str | None) -> int:
    """Delete the stored session; returns the exit code."""
    store, where = open_store(to)
    with_retries(store, lambda s: s.clear())
    sys.stderr.write(f"OLAT session deleted from {where}.\n")
    return 0
