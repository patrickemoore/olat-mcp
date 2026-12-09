import re

import httpx
import pytest
from fake_olat import BASE, COURSE, FORUM, ICAL_URL, FakeOlat

from e2e.conftest import SiteClient
from olat_mcp.client import Cookie, OlatClient, SessionExpiredError, SessionState
from olat_mcp.storage.memory import MemorySessionStore

_COMPONENT = re.compile(r"^/auth/\d")


async def test_keep_alive_and_expiry(olat_site: SiteClient) -> None:
    site, client = olat_site
    assert await client.keep_alive()
    site.expire()
    assert not await client.keep_alive()
    with pytest.raises(SessionExpiredError):
        await client.list_courses()
    assert await client.calendar(ICAL_URL)  # token feeds outlive the session


async def test_expired_session_on_event(olat_site: SiteClient) -> None:
    site, client = olat_site
    await client.forum_threads(COURSE, FORUM)
    site.expire()
    with pytest.raises(SessionExpiredError):
        await client.read_thread(COURSE, FORUM, 0)


async def test_reload_hop_and_cookie_refresh(
    site: FakeOlat, site_store: MemorySessionStore
) -> None:
    async with OlatClient(site_store, min_interval=0) as client:
        await client.list_courses(include_finished=True)
    assert site.reloads == 1
    assert site.requests[:2] == [("GET", "/auth/MyCoursesSite/0")] * 2
    state = site_store.load()
    assert state is not None
    assert [(c.name, c.value) for c in state.cookies] == [("JSESSIONID", "test-session-2")]


async def test_wrong_cookie_is_signed_out(site: FakeOlat) -> None:
    store = MemorySessionStore(SessionState([Cookie("JSESSIONID", "stale")]))
    async with OlatClient(store, min_interval=0) as client:
        with pytest.raises(SessionExpiredError):
            await client.list_courses()
    assert site.requests == [("GET", "/auth/MyCoursesSite/0")]


async def test_site_flags_unsafe_requests(site: FakeOlat) -> None:
    async with httpx.AsyncClient(base_url=BASE, cookies={"JSESSIONID": "test-session"}) as raw:
        await raw.get("/auth/1%3A2%3A3%3Aofo_100%3Afid/")
        await raw.post("/auth/1%3A2%3A3%3Aofo_100%3Afid/", data={"tab": "Closed", "_csrf": "x"})
        await raw.post("/auth/1%3A2%3A3%3Aofo_100%3Afid/", data={"tab": "Closed", "x": "1"})
    assert [m for m, p in site.requests if _COMPONENT.match(p)] == ["GET", "POST", "POST"]
    assert len(site.unexpected) == 3
    site.unexpected.clear()
