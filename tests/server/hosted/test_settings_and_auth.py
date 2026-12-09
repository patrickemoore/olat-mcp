from __future__ import annotations

from typing import Any

import pytest
from fastmcp.server.auth import AccessToken
from fastmcp.server.auth.providers.github import GitHubTokenVerifier
from hosted_env import BASE, ENV, SETTINGS
from key_value.aio.stores.memory import MemoryStore

from olat_mcp.server.hosted.auth import AllowlistGitHubVerifier, encrypted
from olat_mcp.server.hosted.settings import HostedSettings, derive_key


def test_settings_from_env() -> None:
    assert SETTINGS.base_url == BASE
    assert SETTINGS.allowed_github_login == "Student"
    assert SETTINGS.google_cloud_project == "my-project"


def test_settings_name_what_is_missing() -> None:
    env = dict(ENV, OLAT_MCP_SESSION_KEY="")
    del env["GOOGLE_CLOUD_PROJECT"]
    with pytest.raises(ValueError, match="OLAT_MCP_SESSION_KEY, GOOGLE_CLOUD_PROJECT"):
        HostedSettings.from_env(env)


def test_keys_are_derived_per_purpose() -> None:
    assert derive_key("s", "a") == derive_key("s", "a")
    assert derive_key("s", "a") != derive_key("s", "b")
    assert len(derive_key("s", "a")) == 32


@pytest.mark.parametrize(
    ("claims", "allowed"),
    [({"login": "student"}, True), ({"login": "someone-else"}, False), ({}, False), (None, False)],
)
async def test_only_the_allowed_github_account_gets_in(
    monkeypatch: pytest.MonkeyPatch, claims: dict[str, Any] | None, *, allowed: bool
) -> None:
    async def verified(_self: object, token: str) -> AccessToken | None:
        if claims is None:
            return None
        return AccessToken(token=token, client_id="1", scopes=["read:user"], claims=claims)

    monkeypatch.setattr(GitHubTokenVerifier, "verify_token", verified)
    result = await AllowlistGitHubVerifier("Student").verify_token("gho_token")
    assert (result is not None) is allowed


async def test_oauth_state_is_encrypted_at_rest() -> None:
    raw = MemoryStore()
    store = encrypted(raw, SETTINGS)
    await store.put(key="client", value={"secret": "plain"}, collection="clients")
    assert await store.get(key="client", collection="clients") == {"secret": "plain"}
    stored = await raw.get(key="client", collection="olat-mcp-oauth__clients")
    assert stored is not None
    assert "plain" not in str(stored)
