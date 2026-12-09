from helpers import fixture

from olat_mcp.client.events import FormEvent
from olat_mcp.client.forums.parse import parse_forum_posts, parse_forum_threads


def test_forum_threads() -> None:
    first, second = parse_forum_threads(fixture("forum.html"))
    assert (first.title, first.author, first.posts, first.unread) == (
        "Exam dates",
        "Example, Tutor",
        3,
        2,
    )
    assert first.last_modified == "12/9/2026, 8:08 AM"
    assert first.open_event == FormEvent("ofo_300", "o_fi301", "2", {"select": "0"})
    assert (second.index, second.unread, second.open_event) == (1, 0, None)


def test_no_forum() -> None:
    assert parse_forum_threads("<p>nothing</p>") == []


def test_forum_posts() -> None:
    posts = parse_forum_posts(fixture("thread.html"), "https://lms.uzh.ch/")
    assert [(p.title, p.author, p.date) for p in posts] == [
        ("Exam dates", "Example, Tutor", "12/9/2026, 8:07 AM"),
        ("Re: Exam dates", "Example, Student", "12/9/2026, 9:00 AM"),
    ]
    assert posts[0].markdown == "The exam is on **15 January**."
    assert posts[1].markdown == ""
