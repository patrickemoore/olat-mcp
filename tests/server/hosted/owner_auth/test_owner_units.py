from __future__ import annotations

import pytest
from cryptography.fernet import Fernet
from owner_fakes import KEY, OWNER, FakeFirestore

from olat_mcp.server.hosted.owner_auth import build_owner_auth
from olat_mcp.server.hosted.owner_auth.check import OwnerCheck, Verdict
from olat_mcp.server.hosted.owner_auth.keys import CLIENTS, TOKENS, derive_key
from olat_mcp.server.hosted.owner_auth.page import _origin
from olat_mcp.server.hosted.owner_auth.seal import Sealer
from olat_mcp.storage.memory import MemorySessionStore


class Clock:
    def __init__(self) -> None:
        self.now = 1_000_000.0

    def __call__(self) -> float:
        return self.now


def test_derived_keys_differ_per_purpose_and_are_stable() -> None:
    tokens, clients = derive_key(KEY, TOKENS), derive_key(KEY, CLIENTS)
    assert len({tokens, clients, KEY}) == 3
    assert derive_key(KEY, TOKENS) == tokens
    Fernet(tokens)  # a valid Fernet key


def test_sealed_values_expire_and_keep_their_kind() -> None:
    clock = Clock()
    sealer = Sealer(derive_key(KEY, TOKENS), clock)
    code = sealer.seal("code", {"client_id": "c"})
    claims = sealer.unseal("code", code)
    assert claims is not None
    assert claims["client_id"] == "c"
    assert claims["exp"] == int(clock.now) + 300
    assert sealer.unseal("access", code) is None
    clock.now += 301
    assert sealer.unseal("code", code) is None
    assert Sealer(derive_key(KEY, CLIENTS)).unseal("code", code) is None


async def test_lockout_ends_and_old_failures_are_forgotten() -> None:
    clock = Clock()
    check = OwnerCheck(OWNER, delay=0, clock=clock)
    for _ in range(9):
        assert await check.check("guess") is Verdict.WRONG
    clock.now += 15 * 60
    assert await check.check("guess") is Verdict.WRONG  # the nine earlier ones expired
    for _ in range(9):
        await check.check("guess")
    assert await check.check(OWNER) is Verdict.LOCKED
    clock.now += 15 * 60
    assert await check.check(OWNER) is Verdict.OK


def test_csp_origin_only_for_plain_hosts() -> None:
    assert _origin("https", "claude.ai") == "https://claude.ai"
    assert _origin("https", "user@evil;x") == ""
    assert _origin("", "") == ""


def test_owner_code_must_be_long() -> None:
    with pytest.raises(ValueError, match="at least 20"):
        build_owner_auth(
            base_url="https://x.example",
            owner_code="short",
            session_key=KEY,
            store=MemorySessionStore(),
            firestore_client=FakeFirestore(),  # type: ignore[arg-type]
        )
