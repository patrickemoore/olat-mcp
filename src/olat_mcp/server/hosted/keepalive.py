"""``POST /keepalive``: Cloud Scheduler touches the OLAT session so it does not idle out.

The service is public at the Google IAM level (Claude cannot send Google tokens), so this
route checks the scheduler's Google-signed OIDC token itself.
"""

from __future__ import annotations

import asyncio
from typing import TYPE_CHECKING

import jwt
from starlette.responses import Response

if TYPE_CHECKING:
    from starlette.requests import Request

    from olat_mcp.server.hosted.settings import HostedSettings
    from olat_mcp.server.session import OlatSession

GOOGLE_CERTS = "https://www.googleapis.com/oauth2/v3/certs"
GOOGLE_ISSUERS = ("https://accounts.google.com", "accounts.google.com")
REQUIRED_CLAIMS = ["exp", "iat", "aud", "iss", "email"]


class KeepAlive:
    """Answers 204 when OLAT was touched, 503 when the OLAT session is gone."""

    def __init__(
        self, settings: HostedSettings, session: OlatSession, jwks: jwt.PyJWKClient | None = None
    ) -> None:
        """Accept OIDC tokens for ``settings`` signed by Google (or by ``jwks`` in tests)."""
        self._audience = settings.base_url
        self._caller = settings.keepalive_service_account
        self._session = session
        self.jwks = jwks or jwt.PyJWKClient(GOOGLE_CERTS, cache_keys=True)

    def caller_allowed(self, token: str) -> bool:
        """Whether ``token`` is a valid Google OIDC token of the scheduler's service account."""
        try:
            claims = jwt.decode(
                token,
                self.jwks.get_signing_key_from_jwt(token).key,
                algorithms=["RS256"],
                audience=self._audience,
                issuer=GOOGLE_ISSUERS,
                options={"require": REQUIRED_CLAIMS},
            )
        except jwt.PyJWTError:
            return False
        return claims.get("email") == self._caller and claims.get("email_verified") is True

    async def handle(self, request: Request) -> Response:
        """Check the caller, then touch OLAT."""
        scheme, _, token = request.headers.get("authorization", "").partition(" ")
        if scheme.lower() != "bearer" or not token:
            return Response(status_code=401)
        if not await asyncio.to_thread(self.caller_allowed, token):
            return Response(status_code=403)
        alive = await self._session.keep_alive()
        return Response(status_code=204 if alive else 503)
