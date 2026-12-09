"""Fixtures that put the real OlatClient in front of the fake lms.uzh.ch."""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
import respx
from fake_olat import BASE, SESSION_COOKIE, FakeOlat

from olat_mcp.client import Cookie, OlatClient, SessionState
from olat_mcp.storage.memory import MemorySessionStore

if TYPE_CHECKING:
    from collections.abc import AsyncIterator, Iterator

type SiteClient = tuple[FakeOlat, OlatClient]


@pytest.fixture
def site_store() -> MemorySessionStore:
    """A signed-in session for the fake account."""
    return MemorySessionStore(SessionState([Cookie("JSESSIONID", SESSION_COOKIE)], window_id="77"))


@pytest.fixture
def site() -> Iterator[FakeOlat]:
    """The fake site, intercepting all HTTP to lms.uzh.ch; fails the test on odd requests."""
    with respx.mock(base_url=BASE, assert_all_called=False) as router:
        fake = FakeOlat(router)
        yield fake
    assert fake.unexpected == []


@pytest.fixture
async def olat_site(site: FakeOlat, site_store: MemorySessionStore) -> AsyncIterator[SiteClient]:
    """The fake site and a client signed in to it."""
    async with OlatClient(site_store, min_interval=0) as client:
        yield site, client
