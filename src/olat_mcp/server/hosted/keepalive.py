"""``POST /keepalive``: Cloud Scheduler touches the OLAT session so it does not idle out."""

from __future__ import annotations

from typing import TYPE_CHECKING

from starlette.responses import Response

from olat_mcp.server.hosted.google_caller import GoogleCaller

if TYPE_CHECKING:
    import jwt
    from starlette.requests import Request

    from olat_mcp.server.hosted.settings import HostedSettings
    from olat_mcp.server.session import OlatSession


class KeepAlive:
    """Answers 204 when OLAT was touched, 503 when the OLAT session is gone."""

    def __init__(
        self, settings: HostedSettings, session: OlatSession, jwks: jwt.PyJWKClient | None = None
    ) -> None:
        """Accept only the scheduler's OIDC tokens, signed by Google (or by ``jwks`` in tests)."""
        self.caller = GoogleCaller(settings.base_url, settings.keepalive_service_account, jwks)
        self._session = session

    async def handle(self, request: Request) -> Response:
        """Check the caller, then touch OLAT."""
        if refusal := await self.caller.refusal(request):
            return refusal
        alive = await self._session.keep_alive()
        return Response(status_code=204 if alive else 503)
