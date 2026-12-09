from __future__ import annotations

import json

import pytest
from owner_fakes import OWNER, Server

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
