from __future__ import annotations

from owner_fakes import Server
from owner_flow import exchange, get_code, refresh, register


async def test_full_flow_with_refresh_rotation() -> None:
    server = Server()
    client = await register(server.http, client_name="Claude")
    code = await get_code(server.http, client["client_id"])
    tokens = (await exchange(server.http, client["client_id"], code)).json()
    assert tokens["token_type"] == "Bearer"  # noqa: S105
    assert tokens["expires_in"] == 3600
    access = await server.provider.verify_token(tokens["access_token"])
    assert access is not None
    assert access.client_id == client["client_id"]
    rotated = await refresh(server.http, client["client_id"], tokens["refresh_token"])
    assert rotated.status_code == 200, rotated.text
    assert rotated.json()["refresh_token"] != tokens["refresh_token"]
    assert await server.provider.verify_token(rotated.json()["access_token"]) is not None
    again = await refresh(server.http, client["client_id"], tokens["refresh_token"])
    assert again.status_code == 401  # FastMCP: invalid tokens get 401
    assert again.json()["error"] == "invalid_grant"


async def test_code_is_single_use() -> None:
    server = Server()
    client_id = (await register(server.http))["client_id"]
    code = await get_code(server.http, client_id)
    assert (await exchange(server.http, client_id, code)).status_code == 200
    reuse = await exchange(server.http, client_id, code)
    assert reuse.status_code == 401
    assert reuse.json()["error"] == "invalid_grant"


async def test_code_of_another_client_is_rejected() -> None:
    server = Server()
    mine = (await register(server.http))["client_id"]
    theirs = (await register(server.http))["client_id"]
    code = await get_code(server.http, mine)
    assert (await exchange(server.http, theirs, code)).json()["error"] == "invalid_grant"
    assert (await exchange(server.http, mine, code)).status_code == 200


async def test_tokens_of_the_wrong_kind_are_rejected() -> None:
    server = Server()
    client_id = (await register(server.http))["client_id"]
    code = await get_code(server.http, client_id)
    assert await server.provider.verify_token(code) is None
    tokens = (await exchange(server.http, client_id, code)).json()
    assert await server.provider.verify_token(tokens["refresh_token"]) is None
    as_refresh = await refresh(server.http, client_id, tokens["access_token"])
    assert as_refresh.json()["error"] == "invalid_grant"


async def test_refresh_cannot_widen_scope() -> None:
    server = Server()
    client_id = (await register(server.http, scope="read write"))["client_id"]
    tokens = (await exchange(server.http, client_id, await get_code(server.http, client_id))).json()
    wider = await refresh(server.http, client_id, tokens["refresh_token"], scope="admin")
    assert wider.status_code == 400
    assert wider.json()["error"] == "invalid_scope"
