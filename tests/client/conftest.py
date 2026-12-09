from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
import respx
from helpers import BASE, Mocked

from olat_mcp.client import Cookie, OlatClient, SessionState
from olat_mcp.storage.memory import MemorySessionStore

if TYPE_CHECKING:
    from collections.abc import AsyncIterator


@pytest.fixture
def store() -> MemorySessionStore:
    return MemorySessionStore(SessionState([Cookie("JSESSIONID", "abc")], window_id="77"))


@pytest.fixture
async def olat(store: MemorySessionStore) -> AsyncIterator[Mocked]:
    with respx.mock(base_url=BASE, assert_all_called=False) as router:
        async with OlatClient(store, min_interval=0) as client:
            yield client, router
