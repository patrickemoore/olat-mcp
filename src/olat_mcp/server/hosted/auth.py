"""Connector sign-in: GitHub OAuth, limited to the one GitHub account named at deploy time.

The check sits in the token verifier, which runs on every request, so any other account
gets HTTP 401 before a tool is even listed.
"""

from __future__ import annotations

import base64
import logging
from typing import TYPE_CHECKING, Any

from cryptography.fernet import Fernet
from fastmcp.server.auth.oauth_proxy import OAuthProxy
from fastmcp.server.auth.providers.github import GitHubTokenVerifier
from key_value.aio.wrappers.encryption import FernetEncryptionWrapper
from key_value.aio.wrappers.prefix_collections import PrefixCollectionsWrapper

from olat_mcp.server.hosted.settings import derive_key

if TYPE_CHECKING:
    from fastmcp.server.auth import AccessToken
    from key_value.aio.protocols import AsyncKeyValue

    from olat_mcp.server.hosted.settings import HostedSettings

logger = logging.getLogger(__name__)

GITHUB_AUTHORIZE = "https://github.com/login/oauth/authorize"
GITHUB_TOKEN = "https://github.com/login/oauth/access_token"  # noqa: S105 - a URL, not a secret


class AllowlistGitHubVerifier(GitHubTokenVerifier):
    """Accepts GitHub tokens of one account only."""

    def __init__(self, login: str, **kwargs: Any) -> None:  # noqa: ANN401 - passed through
        """Allow ``login`` (case-insensitive); other arguments go to the GitHub verifier."""
        super().__init__(**kwargs)
        self._login = login.casefold()

    async def verify_token(self, token: str) -> AccessToken | None:
        """Verify with GitHub, then reject every account but the allowed one."""
        result = await super().verify_token(token)
        if result is None:
            return None
        login = result.claims.get("login")
        if not isinstance(login, str) or login.casefold() != self._login:
            logger.warning("rejected sign-in from GitHub account %r", login)
            return None
        return result


def encrypted(store: AsyncKeyValue, settings: HostedSettings) -> AsyncKeyValue:
    """Wrap ``store`` so OAuth registrations and GitHub tokens are Fernet-encrypted at rest."""
    key = base64.urlsafe_b64encode(derive_key(settings.session_key, "olat-mcp oauth store"))
    return FernetEncryptionWrapper(
        PrefixCollectionsWrapper(store, prefix="olat-mcp-oauth"),
        fernet=Fernet(key),
        raise_on_decryption_error=False,
    )


def build_auth(settings: HostedSettings, store: AsyncKeyValue) -> OAuthProxy:
    """GitHub OAuth for the connector, with its state kept encrypted in ``store``."""
    verifier = AllowlistGitHubVerifier(
        settings.allowed_github_login, required_scopes=["read:user"], cache_ttl_seconds=300
    )
    return OAuthProxy(
        upstream_authorization_endpoint=GITHUB_AUTHORIZE,
        upstream_token_endpoint=GITHUB_TOKEN,
        upstream_client_id=settings.github_client_id,
        upstream_client_secret=settings.github_client_secret,
        token_verifier=verifier,
        base_url=settings.base_url,
        client_storage=encrypted(store, settings),
        jwt_signing_key=derive_key(settings.session_key, "olat-mcp jwt signing"),
    )
