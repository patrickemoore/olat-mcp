"""Running as a student's own Cloud Run service, reached by Claude as a custom connector."""

from __future__ import annotations

import os
from typing import TYPE_CHECKING

from google.cloud import firestore

from olat_mcp.server.app import build_server
from olat_mcp.server.hosted.budget import BudgetCap
from olat_mcp.server.hosted.google_caller import NO_STAND_INS, GoogleStandIns
from olat_mcp.server.hosted.keepalive import KeepAlive
from olat_mcp.server.hosted.owner_auth import build_owner_auth
from olat_mcp.server.hosted.settings import HostedSettings
from olat_mcp.server.session import OlatSession
from olat_mcp.storage.firestore import FirestoreSessionStore
from olat_mcp.storage.firestore_seen import FirestoreSeenStore

if TYPE_CHECKING:
    from collections.abc import Mapping

    from fastmcp import FastMCP

    from olat_mcp.client import SessionStore


def build_hosted_server(
    settings: HostedSettings,
    session: OlatSession,
    store: SessionStore,
    db: firestore.Client,
    google: GoogleStandIns = NO_STAND_INS,
) -> FastMCP:
    """The MCP server with owner-code sign-in, ``/session``, ``/keepalive`` and ``/budget``.

    ``db`` keeps the OAuth client registrations; ``google`` stands in for Google in tests.
    """
    auth = build_owner_auth(
        base_url=settings.base_url,
        owner_code=settings.owner_code,
        session_key=settings.session_key,
        store=store,
        firestore_client=db,
    )
    server = build_server(session, auth=auth, seen=FirestoreSeenStore(db))
    keepalive = KeepAlive(settings, session, google.jwks)
    server.custom_route("/keepalive", methods=["POST"])(keepalive.handle)
    budget = BudgetCap(settings, google.jwks, google.transport)
    server.custom_route("/budget", methods=["POST"])(budget.handle)
    return server


def run(env: Mapping[str, str] = os.environ) -> None:  # pragma: no cover - needs Google Cloud
    """Serve streamable HTTP on ``$PORT``, as Cloud Run expects."""
    settings = HostedSettings.from_env(env)
    project = settings.google_cloud_project
    db = firestore.Client(project=project)
    store = FirestoreSessionStore(settings.session_key, client=db)
    server = build_hosted_server(settings, OlatSession(lambda: store), store, db)
    server.run(
        transport="http",
        host="0.0.0.0",  # noqa: S104 - Cloud Run routes traffic to the container's port
        port=int(env.get("PORT", "8080")),
        path="/mcp",
        stateless_http=True,
        show_banner=False,
    )
