"""Limits against guessing the owner code and flooding client registration."""

from __future__ import annotations

import asyncio

import pytest
from mcp.server.auth.provider import RegistrationError
from mcp.shared.auth import OAuthClientInformationFull
from owner_fakes import KEY, OWNER, REDIRECT, FakeFirestore

from olat_mcp.server.hosted.owner_auth.check import MAX_FAILURES, OwnerCheck, Verdict
from olat_mcp.server.hosted.owner_auth.clients import (
    MAX_REGISTRATIONS,
    REGISTRATION_WINDOW,
    ClientRegistry,
)


class Clock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


async def test_parallel_guesses_are_capped_by_the_lockout() -> None:
    check = OwnerCheck(OWNER, delay=0.05)
    verdicts = await asyncio.gather(*(check.check("guess") for _ in range(50)))
    assert verdicts.count(Verdict.WRONG) == MAX_FAILURES
    assert verdicts.count(Verdict.LOCKED) == 50 - MAX_FAILURES
    assert await check.check(OWNER) is Verdict.LOCKED


def client(n: int) -> OAuthClientInformationFull:
    return OAuthClientInformationFull.model_validate(
        {"client_id": f"c{n}", "redirect_uris": [REDIRECT]}
    )


def test_registrations_are_rate_limited() -> None:
    clock = Clock()
    db = FakeFirestore()
    registry = ClientRegistry(db, KEY, clock=clock)  # type: ignore[arg-type]
    for n in range(MAX_REGISTRATIONS):
        registry.register(client(n))
    with pytest.raises(RegistrationError):
        registry.register(client(MAX_REGISTRATIONS))
    assert f"c{MAX_REGISTRATIONS}" not in db.docs
    clock.now += REGISTRATION_WINDOW
    registry.register(client(MAX_REGISTRATIONS))
