from hypothesis import given
from hypothesis import strategies as st

from olat_mcp.client.courses.parse import parse_courses, parse_tree


@given(st.text())
def test_parsers_survive_arbitrary_markup(html: str) -> None:
    assert isinstance(parse_courses(html), list)
    assert isinstance(parse_tree(html), list)
