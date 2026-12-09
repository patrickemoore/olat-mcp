from __future__ import annotations

from typing import TYPE_CHECKING, Any

import httpx
import pytest
from hosted_env import BASE, BUDGET, OTHER_CALLERS, SETTINGS, StaticKeys, oidc
from owner_fakes import FakeFirestore

from olat_mcp.server.hosted import build_hosted_server
from olat_mcp.server.hosted.google_caller import GOOGLE_CERTS, GoogleStandIns
from olat_mcp.server.hosted.keepalive import KeepAlive
from olat_mcp.server.session import OlatSession
from olat_mcp.storage.memory import MemorySessionStore

if TYPE_CHECKING:
    from collections.abc import AsyncIterator

FAKE_DB: Any = FakeFirestore()


class FakeSession(OlatSession):
    def __init__(self) -> None:
        super().__init__(MemorySessionStore)
        self.alive = True
        self.touched = 0

    async def keep_alive(self) -> bool:
        self.touched += 1
        return self.alive


@pytest.fixture
def olat() -> FakeSession:
    return FakeSession()


@pytest.fixture
async def http(olat: FakeSession) -> AsyncIterator[httpx.AsyncClient]:
    server = build_hosted_server(
        SETTINGS, olat, MemorySessionStore(), FAKE_DB, GoogleStandIns(StaticKeys())
    )
    app = server.http_app(path="/mcp", stateless_http=True)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=BASE) as client:
        yield client


async def test_mcp_endpoint_needs_a_token(http: httpx.AsyncClient) -> None:
    response = await http.post("/mcp", json={"jsonrpc": "2.0", "id": 1, "method": "ping"})
    assert response.status_code == 401
    assert "resource_metadata" in response.headers["www-authenticate"]
    metadata = await http.get("/.well-known/oauth-authorization-server")
    assert metadata.json()["issuer"].rstrip("/") == BASE


@pytest.mark.parametrize(
    ("authorization", "status"), [*OTHER_CALLERS, (f"Bearer {oidc(email=BUDGET)}", 403)]
)
async def test_keepalive_rejects_other_callers(
    http: httpx.AsyncClient, olat: FakeSession, authorization: str | None, status: int
) -> None:
    headers = {"Authorization": authorization} if authorization else {}
    assert (await http.post("/keepalive", headers=headers)).status_code == status
    assert olat.touched == 0


@pytest.mark.parametrize("audience", [BASE, "https://olat-mcp-7a37q2hq3a-oa.a.run.app"])
async def test_keepalive_touches_olat(
    http: httpx.AsyncClient, olat: FakeSession, audience: str
) -> None:
    auth = {"Authorization": f"Bearer {oidc(aud=audience)}"}
    assert (await http.post("/keepalive", headers=auth)).status_code == 204
    olat.alive = False
    assert (await http.post("/keepalive", headers=auth)).status_code == 503
    assert olat.touched == 2


def test_keepalive_trusts_googles_keys_by_default(olat: FakeSession) -> None:
    assert KeepAlive(SETTINGS, olat).caller.jwks.uri == GOOGLE_CERTS
