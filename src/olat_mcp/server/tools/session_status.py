"""session_status: whether the stored OLAT session still works."""

from __future__ import annotations

from typing import TYPE_CHECKING

from olat_mcp.server.models import SessionStatus
from olat_mcp.server.session import SIGN_IN_AGAIN

if TYPE_CHECKING:
    from collections.abc import Awaitable, Callable

    from olat_mcp.server.session import OlatSession

SIGNED_IN = "Signed in to OLAT. The server keeps the session alive by itself."


def tool(session: OlatSession) -> Callable[..., Awaitable[SessionStatus]]:
    """The session_status tool for ``session``."""

    async def session_status() -> SessionStatus:
        """Check whether the OLAT session still works and when the user signed in.

        If it does not, tell the user to run `olat-mcp login` on their computer.
        """
        signed_in, signed_in_at = await session.status()
        message = SIGNED_IN if signed_in else SIGN_IN_AGAIN
        return SessionStatus(signed_in=signed_in, signed_in_at=signed_in_at, message=message)

    return session_status
