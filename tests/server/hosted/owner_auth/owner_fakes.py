"""Fakes and an app factory for the owner-code authorization server tests."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

import httpx
from cryptography.fernet import Fernet
from starlette.applications import Starlette

from olat_mcp.server.hosted.owner_auth import build_owner_auth
from olat_mcp.storage.memory import MemorySessionStore

if TYPE_CHECKING:
    from fastmcp.server.auth.auth import OAuthProvider

    from olat_mcp.client.session import SessionState
    from olat_mcp.server.hosted.owner_auth.session_route import Verifier

KEY = Fernet.generate_key().decode()
OWNER = "correct-horse-battery-staple"
BASE = "https://olat.example.run.app"
REDIRECT = "https://claude.ai/api/mcp/auth_callback"


class FakeSnapshot:
    def __init__(self, data: dict[str, Any] | None) -> None:
        self.exists = data is not None
        self._data = data

    def to_dict(self) -> dict[str, Any] | None:
        return self._data


class FakeDoc:
    def __init__(self) -> None:
        self.data: dict[str, Any] | None = None

    def get(self) -> FakeSnapshot:
        return FakeSnapshot(self.data)

    def set(self, data: dict[str, Any]) -> None:
        self.data = data


class FakeFirestore:
    """A Firestore client with one collection of many documents."""

    def __init__(self) -> None:
        self.docs: dict[str, FakeDoc] = {}
        self.collections: list[str] = []

    def collection(self, name: str) -> FakeFirestore:
        self.collections.append(name)
        return self

    def document(self, doc_id: str) -> FakeDoc:
        return self.docs.setdefault(doc_id, FakeDoc())


async def accept(state: SessionState) -> SessionState:
    """A session check that OLAT always passes."""
    return state


class Server:
    """The provider wired to fakes, plus an HTTP client for its routes."""

    def __init__(self, verify: Verifier = accept) -> None:
        self.db = FakeFirestore()
        self.store = MemorySessionStore()
        self.provider: OAuthProvider = build_owner_auth(
            base_url=BASE,
            owner_code=OWNER,
            session_key=KEY,
            store=self.store,
            firestore_client=self.db,  # type: ignore[arg-type]
            failure_delay=0,
            verify_session=verify,
        )
        app = Starlette(routes=self.provider.get_routes("/mcp"))
        self.http = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=BASE)
