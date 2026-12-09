from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
from mcp.server.auth.provider import TokenError
from owner_fakes import Server
from owner_flow import exchange, get_code, register

if TYPE_CHECKING:
    from mcp.shared.auth import OAuthClientInformationFull


async def setup() -> tuple[Server, OAuthClientInformationFull, str]:
    server = Server()
    client_id = (await register(server.http))["client_id"]
    client = await server.provider.get_client(client_id)
    assert client is not None
    return server, client, await get_code(server.http, client_id)


async def test_exchanging_a_loaded_code_twice_fails() -> None:
    server, client, code = await setup()
    loaded = await server.provider.load_authorization_code(client, code)
    assert loaded is not None
    await server.provider.exchange_authorization_code(client, loaded)
    with pytest.raises(TokenError) as raised:
        await server.provider.exchange_authorization_code(client, loaded)
    assert raised.value.error == "invalid_grant"


async def test_refresh_scope_and_reuse_checks() -> None:
    server, client, code = await setup()
    tokens = (await exchange(server.http, client.client_id or "", code)).json()
    loaded = await server.provider.load_refresh_token(client, tokens["refresh_token"])
    assert loaded is not None
    with pytest.raises(TokenError) as wide:
        await server.provider.exchange_refresh_token(client, loaded, ["admin"])
    assert wide.value.error == "invalid_scope"
    await server.provider.exchange_refresh_token(client, loaded, [])
    with pytest.raises(TokenError) as reused:
        await server.provider.exchange_refresh_token(client, loaded, [])
    assert reused.value.error == "invalid_grant"


async def test_revoked_tokens_stop_working() -> None:
    server, client, code = await setup()
    tokens = (await exchange(server.http, client.client_id or "", code)).json()
    access = await server.provider.load_access_token(tokens["access_token"])
    refresh = await server.provider.load_refresh_token(client, tokens["refresh_token"])
    assert access is not None
    assert refresh is not None
    await server.provider.revoke_token(access)
    await server.provider.revoke_token(refresh)
    assert await server.provider.verify_token(tokens["access_token"]) is None
    assert await server.provider.load_refresh_token(client, tokens["refresh_token"]) is None


async def test_reregistering_replaces_the_client() -> None:
    server, client, _ = await setup()
    renamed = client.model_copy(update={"client_name": "Renamed"})
    await server.provider.register_client(renamed)
    assert await server.provider.get_client(client.client_id or "") == renamed
