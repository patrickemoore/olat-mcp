from datetime import UTC, datetime

import pytest
from helpers import fixture

from olat_mcp.client.feeds.api import check_feed_url
from olat_mcp.client.feeds.ical import parse_ical
from olat_mcp.client.feeds.rss import parse_rss


def test_rss() -> None:
    first, second = parse_rss(fixture("feed.rss"))
    assert first.title == "New file in Materials"
    assert first.link == "https://lms.uzh.ch/url/RepositoryEntry/1001/CourseNode/13"
    assert first.published == datetime(2026, 12, 8, 10, tzinfo=UTC)
    assert first.text == "sheet 2.pdf was added"
    assert (second.published, second.text) == (None, "")


def test_ical() -> None:
    lecture, exam = parse_ical(fixture("feed.ics"))
    assert lecture.summary == "Lecture, week 1"
    assert (lecture.start, lecture.end) == ("20261214T101500", "20261214T120000")
    assert lecture.location == "BIN 0.K.02"
    assert lecture.description == "Bring a laptop\nand charger please"
    assert (exam.summary, exam.start, exam.location) == ("Exam", "", "")


@pytest.mark.parametrize(
    "url", ["https://lms.uzh.ch/rss/personal/u/t/olat.rss", "https://lms.uzh.ch/ical/user/u/t.ics"]
)
def test_feed_urls(url: str) -> None:
    assert check_feed_url(url) == url


@pytest.mark.parametrize(
    "url", ["https://evil.example/rss/personal/x", "https://lms.uzh.ch/auth/1%3A2/"]
)
def test_rejects_other_urls(url: str) -> None:
    with pytest.raises(ValueError, match="not an OLAT"):
        check_feed_url(url)
