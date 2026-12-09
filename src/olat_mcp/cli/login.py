"""``olat-mcp login`` and ``logout``: get a fresh OLAT session into the right store.

The session goes to the OS keychain, or with ``--project`` to the student's own Firestore,
encrypted (see :mod:`olat_mcp.storage.firestore`).
"""

from __future__ import annotations

import asyncio
import sys
from typing import TYPE_CHECKING

from olat_mcp.client.auth.browser import capture_session
from olat_mcp.client.auth.verify import verify

if TYPE_CHECKING:
    from olat_mcp.client.session import SessionState, SessionStore


async def sign_in(wait_seconds: float) -> SessionState:
    """Run the browser sign-in and return the verified OLAT session."""
    return await verify(await capture_session(wait_seconds))


def open_store(project: str | None) -> tuple[SessionStore, str]:
    """Return the session store for ``project`` (keychain if None) and a description of it."""
    if project is None:
        from olat_mcp.storage.keychain import KeychainSessionStore  # noqa: PLC0415

        return KeychainSessionStore(), "this computer's keychain"
    from olat_mcp.storage import firestore  # noqa: PLC0415 - needs the cloud extra

    credentials = firestore.user_credentials(project)
    key = firestore.fetch_session_key(project, credentials)
    store = firestore.FirestoreSessionStore(key, project=project, credentials=credentials)
    return store, f"Firestore in {project}, encrypted"


def login(project: str | None, wait_seconds: float) -> int:
    """Sign in and save the session; returns the exit code."""
    # Open the store first, so a missing cloud sign-in shows up before the browser does.
    store, where = open_store(project)
    sys.stderr.write("A browser window opens on lms.uzh.ch. Sign in with edu-ID there.\n")
    store.save(asyncio.run(sign_in(wait_seconds)))
    sys.stderr.write(f"Signed in. OLAT session saved to {where}.\n")
    return 0


def logout(project: str | None) -> int:
    """Delete the stored session; returns the exit code."""
    store, where = open_store(project)
    store.clear()
    sys.stderr.write(f"OLAT session deleted from {where}.\n")
    return 0
