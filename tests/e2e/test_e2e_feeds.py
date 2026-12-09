from fake_olat import ICAL_URL, RSS_URL

from e2e.conftest import SiteClient


async def test_find_news_feed_url(olat_site: SiteClient) -> None:
    site, client = olat_site
    assert await client.find_news_feed_url() == RSS_URL
    assert ("POST", "/auth/7:1:2:2:1/") in site.requests


async def test_news(olat_site: SiteClient) -> None:
    _, client = olat_site
    items = await client.news(RSS_URL)
    assert [i.title for i in items] == ["New file in Materials", "Welcome to OLAT!"]
    assert items[0].text == "sheet 2.pdf was added"


async def test_calendar(olat_site: SiteClient) -> None:
    _, client = olat_site
    events = await client.calendar(ICAL_URL)
    assert [e.summary for e in events] == ["Lecture, week 1", "Exam"]
    assert events[0].start == "20261214T101500"
