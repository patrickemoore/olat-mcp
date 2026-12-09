import pytest
from helpers import BASE, Mocked, commands, fixture

from olat_mcp.client import OlatError

RSS = f"{BASE}/rss/personal/someone/token123/olat.rss"
EMPTY = "<html><body></body></html>"
NOTIFICATIONS = "/auth/HomeSite/4242/notifications/0"


async def test_news_feed(olat: Mocked) -> None:
    client, router = olat
    router.get("/auth/MyCoursesSite/0").respond(text=fixture("courses.html"))
    router.get(NOTIFICATIONS).respond(text=fixture("notifications.html"))
    tab = router.post("/auth/7:1:2:2:1/").mock(return_value=commands(f'<a href="{RSS}">x</a>'))
    assert await client.find_news_feed_url() == RSS
    assert tab.calls[0].request.content.decode() == "taid=2&_csrf=csrf-noti"
    router.get("/rss/personal/someone/token123/olat.rss").respond(text=fixture("feed.rss"))
    assert (await client.news(RSS))[0].title == "New file in Materials"
    router.get("/ical/user/someone/t.ics").respond(text=fixture("feed.ics"))
    events = await client.calendar(f"{BASE}/ical/user/someone/t.ics")
    assert events[0].summary == "Lecture, week 1"


async def test_news_feed_lookup_failures(olat: Mocked) -> None:
    client, router = olat
    courses = router.get("/auth/MyCoursesSite/0").respond(text=EMPTY)
    with pytest.raises(OlatError, match="home page"):
        await client.find_news_feed_url()
    courses.respond(text=fixture("courses.html"))
    notifications = router.get(NOTIFICATIONS).respond(text=EMPTY)
    with pytest.raises(OlatError, match="RSS tab"):
        await client.find_news_feed_url()
    notifications.respond(text=fixture("notifications.html"))
    router.post("/auth/7:1:2:2:1/").mock(return_value=commands("<p>none</p>"))
    with pytest.raises(OlatError, match="did not show"):
        await client.find_news_feed_url()
