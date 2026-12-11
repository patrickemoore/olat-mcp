from hypothesis import given
from hypothesis import strategies as st

from olat_mcp.client.forums.parse import parse_forum_threads


@given(st.text())
def test_thread_parser_survives_arbitrary_markup(html: str) -> None:
    assert isinstance(parse_forum_threads(html), list)
