from xml.sax.saxutils import escape

from hypothesis import given
from hypothesis import strategies as st

from olat_mcp.client.feeds.ical import parse_ical
from olat_mcp.client.feeds.rss import parse_rss

# XML 1.0 cannot carry control characters, and ElementTree normalises line endings.
_text = st.text(
    st.characters(blacklist_categories=("Cc", "Cs", "Zl", "Zp"), blacklist_characters="\r"),
    max_size=40,
)


@given(st.text())
def test_ical_never_raises_and_counts_events(text: str) -> None:
    assert len(parse_ical(text)) <= text.count("BEGIN:VEVENT")


@given(_text)
def test_ical_summary_survives_escaping(summary: str) -> None:
    escaped = summary.replace("\\", "\\\\").replace(";", r"\;").replace(",", "\\,")
    feed = f"BEGIN:VEVENT\r\nSUMMARY:{escaped}\r\nEND:VEVENT\r\n"
    assert [e.summary for e in parse_ical(feed)] == [summary]


@given(st.lists(st.tuples(_text, _text), max_size=5))
def test_rss_keeps_every_item_with_stripped_title(items: list[tuple[str, str]]) -> None:
    body = "".join(
        f"<item><title>{escape(t)}</title><link>{escape(link)}</link></item>" for t, link in items
    )
    parsed = parse_rss(f"<rss><channel>{body}</channel></rss>")
    assert [(p.title, p.link) for p in parsed] == [(t.strip(), link.strip()) for t, link in items]
