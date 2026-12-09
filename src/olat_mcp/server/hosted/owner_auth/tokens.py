"""Authorization codes and tokens as sealed values, plus the record of used ones."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from fastmcp.server.auth.auth import AccessToken
from mcp.server.auth.provider import AuthorizationCode, RefreshToken
from mcp.shared.auth import OAuthToken

from olat_mcp.server.hosted.owner_auth.seal import TTL

if TYPE_CHECKING:
    from olat_mcp.server.hosted.owner_auth.seal import Kind, Sealer

_GRANT_KEYS = (
    "client_id",
    "scopes",
    "resource",
    "redirect_uri",
    "redirect_uri_provided_explicitly",
    "code_challenge",
)


class TokenMint:
    """Issues and opens codes and tokens.

    Codes are single use and refresh tokens rotate, so their ids are remembered until they
    expire. Memory suffices: the service runs one instance, and a restart only lets an
    unexpired code or old refresh token be replayed by someone who already holds it.
    """

    def __init__(self, sealer: Sealer) -> None:
        """Seal everything with ``sealer``."""
        self.sealer = sealer
        self._used: dict[str, int] = {}

    def issue_code(self, pending: dict[str, Any]) -> str:
        """Turn an approved authorization request into a code."""
        return self.sealer.seal("code", pending)

    def load_code(self, client_id: str, code: str) -> AuthorizationCode | None:
        """Open ``code`` if it is fresh, unused and was issued to ``client_id``."""
        claims = self._open("code", code, client_id)
        if claims is None:
            return None
        return AuthorizationCode(code=code, expires_at=claims["exp"], **_grant(claims))

    def load_refresh(self, client_id: str, token: str) -> RefreshToken | None:
        """Open a refresh token if it is fresh, unrotated and belongs to ``client_id``."""
        claims = self._open("refresh", token, client_id)
        if claims is None:
            return None
        return RefreshToken(token=token, expires_at=claims["exp"], **_grant(claims))

    def load_access(self, token: str) -> AccessToken | None:
        """Open an access token if it is fresh and not revoked."""
        claims = self._open("access", token, None)
        if claims is None:
            return None
        return AccessToken(token=token, expires_at=claims["exp"], **_grant(claims))

    def consume(self, kind: Kind, value: str) -> bool:
        """Mark ``value`` used; False if it was already used or does not open."""
        claims = self._open(kind, value, None)
        if claims is None:
            return False
        now = int(self.sealer.clock())
        self._used = {jti: exp for jti, exp in self._used.items() if exp > now}
        self._used[claims["jti"]] = claims["exp"]
        return True

    def issue_tokens(self, client_id: str, scopes: list[str], resource: str | None) -> OAuthToken:
        """Return a fresh access token and a fresh refresh token."""
        grant = {"client_id": client_id, "scopes": scopes, "resource": resource}
        return OAuthToken(
            access_token=self.sealer.seal("access", grant),
            expires_in=TTL["access"],
            refresh_token=self.sealer.seal("refresh", grant),
            scope=" ".join(scopes) or None,
        )

    def _open(self, kind: Kind, value: str, client_id: str | None) -> dict[str, Any] | None:
        claims = self.sealer.unseal(kind, value)
        if claims is None or claims["jti"] in self._used:
            return None
        if client_id is not None and claims["client_id"] != client_id:
            return None
        return claims


def _grant(claims: dict[str, Any]) -> dict[str, Any]:
    return {k: claims[k] for k in _GRANT_KEYS if k in claims}
