"""``POST /keepalive``: an uptime check touches the OLAT session so it does not idle out.

Cloud Monitoring calls it every 15 minutes with an OIDC token of the project's Monitoring
service agent. Its audience is the service's own run.app URL with a hash in it, which the
service cannot know without a deploy cycle, so only the signature and the account are checked:
Google issues tokens for that per-project agent only to this project's uptime checks.
"""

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
        """Accept only the uptime check's OIDC tokens, signed by Google (or ``jwks`` in tests)."""
        self.caller = GoogleCaller(None, settings.keepalive_service_account, jwks)
        self._session = session

    async def handle(self, request: Request) -> Response:
        """Check the caller, then touch OLAT."""
        if refusal := await self.caller.refusal(request):
            return refusal
        alive = await self._session.keep_alive()
        return Response(status_code=204 if alive else 503)
