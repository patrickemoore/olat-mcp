"""The OAuth authorization server, with the owner code as the only credential."""

from __future__ import annotations

from typing import TYPE_CHECKING

from fastmcp.server.auth.auth import OAuthProvider
from mcp.server.auth.provider import RefreshToken, TokenError, construct_redirect_uri
from mcp.server.auth.settings import ClientRegistrationOptions, RevocationOptions

if TYPE_CHECKING:
    from fastmcp.server.auth.auth import AccessToken
    from mcp.server.auth.provider import AuthorizationCode, AuthorizationParams
    from mcp.shared.auth import OAuthClientInformationFull, OAuthToken
    from starlette.routing import Route

    from olat_mcp.server.hosted.owner_auth.clients import ClientRegistry
    from olat_mcp.server.hosted.owner_auth.tokens import TokenMint


class OwnerAuthProvider(OAuthProvider):
    """Issues tokens only after the owner code was entered on the consent page.

    There is a single user, so knowing the owner code is being the owner. Revoking marks a
    token used; to revoke everything, rotate the session key, which everything depends on.
    """

    def __init__(
        self, *, base_url: str, mint: TokenMint, clients: ClientRegistry, routes: list[Route]
    ) -> None:
        """Serve at ``base_url``; ``routes`` are added to the standard OAuth ones."""
        super().__init__(
            base_url=base_url,
            client_registration_options=ClientRegistrationOptions(enabled=True),
            revocation_options=RevocationOptions(enabled=True),
        )
        self._mint, self._clients = mint, clients
        self._extra_routes = routes

    async def get_client(self, client_id: str) -> OAuthClientInformationFull | None:  # noqa: D102
        return self._clients.get(client_id)

    async def register_client(self, client_info: OAuthClientInformationFull) -> None:  # noqa: D102
        self._clients.register(client_info)

    async def authorize(
        self, client: OAuthClientInformationFull, params: AuthorizationParams
    ) -> str:
        """Send the browser to the consent page instead of issuing a code here."""
        claims = params.model_dump(mode="json")
        claims.update(client_id=client.client_id, scopes=params.scopes or [])
        request = self._mint.sealer.seal("request", claims)
        return construct_redirect_uri(f"{str(self.base_url).rstrip('/')}/consent", request=request)

    async def load_authorization_code(  # noqa: D102
        self, client: OAuthClientInformationFull, authorization_code: str
    ) -> AuthorizationCode | None:
        return self._mint.load_code(client.client_id or "", authorization_code)

    async def exchange_authorization_code(  # noqa: D102
        self,
        client: OAuthClientInformationFull,  # noqa: ARG002 - load_authorization_code checked it
        authorization_code: AuthorizationCode,
    ) -> OAuthToken:
        if not self._mint.consume("code", authorization_code.code):
            raise TokenError(error="invalid_grant", error_description="code already used")
        c = authorization_code
        return self._mint.issue_tokens(c.client_id, c.scopes, c.resource)

    async def load_refresh_token(  # noqa: D102
        self, client: OAuthClientInformationFull, refresh_token: str
    ) -> RefreshToken | None:
        return self._mint.load_refresh(client.client_id or "", refresh_token)

    async def exchange_refresh_token(
        self,
        client: OAuthClientInformationFull,  # noqa: ARG002 - load_refresh_token checked it
        refresh_token: RefreshToken,
        scopes: list[str],
    ) -> OAuthToken:
        """Rotate: the old refresh token stops working as the new pair is issued."""
        if not set(scopes) <= set(refresh_token.scopes):
            raise TokenError(error="invalid_scope", error_description="scope too wide")
        if not self._mint.consume("refresh", refresh_token.token):
            raise TokenError(error="invalid_grant", error_description="token already used")
        return self._mint.issue_tokens(refresh_token.client_id, scopes, refresh_token.resource)

    async def load_access_token(self, token: str) -> AccessToken | None:  # noqa: D102
        return self._mint.load_access(token)

    async def revoke_token(self, token: AccessToken | RefreshToken) -> None:  # noqa: D102
        self._mint.consume("refresh" if isinstance(token, RefreshToken) else "access", token.token)

    def get_routes(self, mcp_path: str | None = None) -> list[Route]:
        """The OAuth routes plus the consent and session routes."""
        return [*super().get_routes(mcp_path), *self._extra_routes]
