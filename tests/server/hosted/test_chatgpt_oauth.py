"""ChatGPT connects to the hosted server: discovery, registration, owner code, tokens, tools."""

from __future__ import annotations

import json
from contextlib import asynccontextmanager
from typing import TYPE_CHECKING, Any

import httpx
import pytest
from chatgpt_client import LEGACY_REDIRECT, STABLE_REDIRECT, ChatGpt
from hosted_env import BASE, ENV, SETTINGS, StaticKeys
from owner_fakes import FakeFirestore

from olat_mcp.server.hosted import build_hosted_server
from olat_mcp.server.hosted.google_caller import GoogleStandIns
from olat_mcp.server.session import OlatSession
from olat_mcp.storage.memory import MemorySessionStore

if TYPE_CHECKING:
    from collections.abc import AsyncIterator

OWNER = ENV["OLAT_MCP_OWNER_CODE"]
INIT = {
    "protocolVersion": "2025-06-18",
    "capabilities": {},
    "clientInfo": {"name": "openai-mcp", "version": "1"},
}


@asynccontextmanager
async def _hosted() -> AsyncIterator[httpx.AsyncClient]:
    db: Any = FakeFirestore()
    server = build_hosted_server(
        SETTINGS,
        OlatSession(MemorySessionStore),
        MemorySessionStore(),
        db,
        GoogleStandIns(StaticKeys()),
    )
    app = server.http_app(path="/mcp", stateless_http=True)
    transport = httpx.ASGITransport(app=app)
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=transport, base_url=BASE) as client,
    ):
        yield client


def _rpc(response: httpx.Response) -> dict[str, Any]:
    assert response.status_code == 200, response.text
    data = next(line for line in response.text.splitlines() if line.startswith("data: "))
    result: dict[str, Any] = json.loads(data.removeprefix("data: "))["result"]
    return result


@pytest.mark.parametrize(
    ("redirect", "auth_method"),
    [(STABLE_REDIRECT, "client_secret_post"), (LEGACY_REDIRECT, "none")],
)
async def test_chatgpt_connects_and_lists_read_only_tools(redirect: str, auth_method: str) -> None:
    async with _hosted() as http:
        await _connect(ChatGpt(http, redirect=redirect, auth_method=auth_method))


async def _connect(chatgpt: ChatGpt) -> None:
    redirect = chatgpt.redirect
    await chatgpt.discover()
    assert "S256" in chatgpt.meta["code_challenge_methods_supported"]
    await chatgpt.register()
    code = await chatgpt.authorize(OWNER)
    grant = {"code": code, "redirect_uri": redirect, "code_verifier": chatgpt.verifier}
    tokens = await chatgpt.token(grant_type="authorization_code", **grant)
    assert _rpc(await chatgpt.mcp(tokens["access_token"], "initialize", INIT))["serverInfo"]
    tools = _rpc(await chatgpt.mcp(tokens["access_token"], "tools/list", {}))["tools"]
    assert {"search", "fetch"} <= {t["name"] for t in tools}
    assert all(t["annotations"]["readOnlyHint"] is True for t in tools)
    renewed = await chatgpt.token(grant_type="refresh_token", refresh_token=tokens["refresh_token"])
    assert _rpc(await chatgpt.mcp(renewed["access_token"], "tools/list", {}))["tools"]


async def test_a_stale_token_sends_chatgpt_back_to_sign_in() -> None:
    async with _hosted() as http:
        chatgpt = ChatGpt(http)
        await chatgpt.discover()
        response = await chatgpt.mcp("expired-or-forged", "tools/list", {})
    assert response.status_code == 401
    assert "resource_metadata=" in response.headers["www-authenticate"]
