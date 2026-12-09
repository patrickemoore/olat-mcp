"""Wires the owner-code authorization server together from the service's settings."""

from __future__ import annotations

from typing import TYPE_CHECKING

from olat_mcp.client.auth.verify import verify
from olat_mcp.server.hosted.owner_auth.check import OwnerCheck
from olat_mcp.server.hosted.owner_auth.clients import ClientRegistry
from olat_mcp.server.hosted.owner_auth.consent import ConsentRoutes
from olat_mcp.server.hosted.owner_auth.keys import CLIENTS, TOKENS, derive_key
from olat_mcp.server.hosted.owner_auth.pairing import PairRoutes
from olat_mcp.server.hosted.owner_auth.provider import OwnerAuthProvider
from olat_mcp.server.hosted.owner_auth.seal import Sealer
from olat_mcp.server.hosted.owner_auth.session_route import SessionRoutes
from olat_mcp.server.hosted.owner_auth.tokens import TokenMint

if TYPE_CHECKING:
    from fastmcp.server.auth.auth import OAuthProvider
    from google.cloud import firestore

    from olat_mcp.client.session import SessionStore
    from olat_mcp.server.hosted.owner_auth.session_route import Verifier

MIN_OWNER_CODE = 20  # long enough that ten guesses per 15 minutes never find it


def build_owner_auth(  # noqa: PLR0913 - every argument is a separate setting
    *,
    base_url: str,
    owner_code: str,
    session_key: str,
    store: SessionStore,
    firestore_client: firestore.Client,
    failure_delay: float = 1.0,
    verify_session: Verifier = verify,
) -> OAuthProvider:
    """Return the auth provider for the hosted server.

    Args:
        base_url: Public URL of the service, as clients reach it.
        owner_code: The secret the student types to connect a client (OLAT_MCP_OWNER_CODE).
        session_key: The Fernet key (OLAT_MCP_SESSION_KEY); all other keys derive from it.
        store: Where POST /session saves the OLAT session.
        firestore_client: Where registered OAuth clients are kept.
        failure_delay: Seconds to wait after a wrong owner code; tests set it to 0.
        verify_session: Checks a pushed session with OLAT before it is saved.

    Raises:
        ValueError: If ``owner_code`` is shorter than ``MIN_OWNER_CODE``.
    """
    if len(owner_code) < MIN_OWNER_CODE:
        msg = f"the owner code must be at least {MIN_OWNER_CODE} characters"
        raise ValueError(msg)
    mint = TokenMint(Sealer(derive_key(session_key, TOKENS)))
    clients = ClientRegistry(firestore_client, derive_key(session_key, CLIENTS))
    check = OwnerCheck(owner_code, delay=failure_delay)
    pair = PairRoutes(mint.sealer, check, base_url)
    routes = [*ConsentRoutes(mint, clients, check).routes(), *pair.routes()]
    routes += SessionRoutes(store, check, verify_session).routes()
    return OwnerAuthProvider(base_url=base_url, mint=mint, clients=clients, routes=routes)
