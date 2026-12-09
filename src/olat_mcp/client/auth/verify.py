"""Check that a session captured in the browser also works from plain HTTP."""

from __future__ import annotations

from typing import TYPE_CHECKING

from olat_mcp.client import OlatClient
from olat_mcp.client.auth.browser import SignInError
from olat_mcp.client.errors import OlatError
from olat_mcp.storage.memory import MemorySessionStore

if TYPE_CHECKING:
    from olat_mcp.client.session import SessionState


async def verify(state: SessionState) -> SessionState:
    """Check the session works without a browser; return it with refreshed cookies."""
    if not state.cookies:
        msg = "OLAT set no cookies; nothing to save"
        raise SignInError(msg)
    store = MemorySessionStore(state)
    try:
        async with OlatClient(store) as client:
            ok = await client.keep_alive()
    except OlatError as exc:
        msg = f"OLAT rejected the session outside the browser: {exc}"
        raise SignInError(msg) from exc
    if not ok:
        msg = "OLAT signed the session out as soon as it left the browser"
        raise SignInError(msg)
    return store.load() or state
