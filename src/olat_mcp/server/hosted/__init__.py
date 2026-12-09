"""Running as a student's own Cloud Run service, reached by Claude as a custom connector."""

from __future__ import annotations

import os
from typing import TYPE_CHECKING

from key_value.aio.stores.firestore import FirestoreStore

from olat_mcp.server.app import build_server
from olat_mcp.server.hosted.auth import build_auth
from olat_mcp.server.hosted.keepalive import KeepAlive
from olat_mcp.server.hosted.settings import HostedSettings
from olat_mcp.server.session import OlatSession
from olat_mcp.storage.firestore import FirestoreSessionStore

if TYPE_CHECKING:
    from collections.abc import Mapping

    import jwt
    from fastmcp import FastMCP
    from key_value.aio.protocols import AsyncKeyValue


def build_hosted_server(
    settings: HostedSettings,
    session: OlatSession,
    store: AsyncKeyValue,
    jwks: jwt.PyJWKClient | None = None,
) -> FastMCP:
    """The MCP server with GitHub sign-in, OAuth state in ``store``, and ``/keepalive``."""
    server = build_server(session, auth=build_auth(settings, store))
    keepalive = KeepAlive(settings, session, jwks)
    server.custom_route("/keepalive", methods=["POST"])(keepalive.handle)
    return server


def run(env: Mapping[str, str] = os.environ) -> None:  # pragma: no cover - needs Google Cloud
    """Serve streamable HTTP on ``$PORT``, as Cloud Run expects."""
    settings = HostedSettings.from_env(env)
    project = settings.google_cloud_project
    session = OlatSession(lambda: FirestoreSessionStore(settings.session_key, project=project))
    server = build_hosted_server(settings, session, FirestoreStore(project=project))
    server.run(
        transport="http",
        host="0.0.0.0",  # noqa: S104 - Cloud Run routes traffic to the container's port
        port=int(env.get("PORT", "8080")),
        path="/mcp",
        stateless_http=True,
        show_banner=False,
    )
