from olat_mcp.extract import paginate


def test_short_text_is_one_part() -> None:
    assert paginate(["a", "b"]) == ["a\n\nb"]


def test_sections_are_grouped_up_to_the_size() -> None:
    assert paginate(["aaaa", "bbbb", "cc"], size=10) == ["aaaa\n\nbbbb", "cc"]


def test_huge_sections_are_cut() -> None:
    assert paginate(["x" * 25], size=10) == ["x" * 10, "x" * 10, "x" * 5]


def test_nothing_gives_no_parts() -> None:
    assert paginate([]) == []
