from __future__ import annotations

import json

import pytest
from owner_fakes import OWNER, Server

from olat_mcp.client.auth.browser import SignInError
from olat_mcp.client.session import Cookie, SessionState

STATE = SessionState([Cookie("JSESSIONID", "secret-cookie")], window_id="42")
AUTH = {"Authorization": f"Bearer {OWNER}"}


async def test_push_and_clear() -> None:
    server = Server()
    pushed = await server.http.post("/session", content=STATE.to_json(), headers=AUTH)
    assert pushed.status_code == 204
    assert server.store.load() == STATE
    cleared = await server.http.delete("/session", headers=AUTH)
    assert cleared.status_code == 204
    assert server.store.load() is None


@pytest.mark.parametrize(
    "headers", [{}, {"Authorization": "Bearer nope"}, {"Authorization": OWNER}]
)
async def test_bad_owner_code_is_401(headers: dict[str, str]) -> None:
    server = Server()
    pushed = await server.http.post("/session", content=STATE.to_json(), headers=headers)
    assert pushed.status_code == 401
    assert pushed.headers["www-authenticate"] == "Bearer"
    assert (await server.http.delete("/session", headers=headers)).status_code == 401
    assert server.store.load() is None


@pytest.mark.parametrize(
    "body",
    [
        b"not json",
        b"\xff",
        b"[]",
        b"3",
        b"{}",
        json.dumps({"cookies": [{"name": "a"}]}).encode(),
        json.dumps({"cookies": [{"name": 1, "value": "v"}]}).encode(),
        json.dumps({"cookies": [], "window_id": 7}).encode(),
        json.dumps({"cookies": [], "extra": 1}).encode(),
        STATE.to_json().encode() + b" " * 70_000,
    ],
)
async def test_bad_body_is_400(body: bytes) -> None:
    server = Server()
    pushed = await server.http.post("/session", content=body, headers=AUTH)
    assert pushed.status_code == 400
    assert server.store.load() is None


async def test_session_failures_count_towards_lockout() -> None:
    server = Server()
    for _ in range(10):
        await server.http.post("/session", headers={"Authorization": "Bearer guess"})
    locked = await server.http.post("/session", content=STATE.to_json(), headers=AUTH)
    assert locked.status_code == 429


async def test_signed_out_session_is_422_and_not_saved() -> None:
    async def reject(_state: SessionState) -> SessionState:
        msg = "signed out"
        raise SignInError(msg)

    server = Server(verify=reject)
    pushed = await server.http.post("/session", content=STATE.to_json(), headers=AUTH)
    assert pushed.status_code == 422
    assert "Sign in to lms.uzh.ch" in pushed.text
    assert server.store.load() is None


async def test_verified_session_is_saved_with_refreshed_cookies() -> None:
    fresh = SessionState([Cookie("JSESSIONID", "fresh")], window_id="42")

    async def refresh(_state: SessionState) -> SessionState:
        return fresh

    server = Server(verify=refresh)
    await server.http.post("/session", content=STATE.to_json(), headers=AUTH)
    assert server.store.load() == fresh


@pytest.mark.parametrize("path", ["/session", "/pair"])
async def test_browsers_may_call_with_the_owner_code(path: str) -> None:
    server = Server()
    preflight = await server.http.options(path, headers={"Origin": "chrome-extension://abc"})
    assert preflight.status_code == 204
    assert preflight.headers["access-control-allow-origin"] == "*"
    assert "Authorization" in preflight.headers["access-control-allow-headers"]
    denied = await server.http.post(path)
    assert denied.status_code == 401
    assert denied.headers["access-control-allow-origin"] == "*"
