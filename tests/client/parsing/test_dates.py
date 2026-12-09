from datetime import datetime

import pytest

from olat_mcp.client.parsing.dates import CEST, CET, parse_date


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("Ends at Wednesday, 12/9/2026, 12:00 PM", datetime(2026, 12, 9, 12, 0, tzinfo=CET)),
        ("12/9/2026, 12:30 AM", datetime(2026, 12, 9, 0, 30, tzinfo=CET)),
        ("Closed | 11/13/2026, 11:59 PM", datetime(2026, 11, 13, 23, 59, tzinfo=CET)),
        ("7/1/2026, 9:05 AM", datetime(2026, 7, 1, 9, 5, tzinfo=CEST)),
        ("Endet am 09.12.2026 14:00", datetime(2026, 12, 9, 14, 0, tzinfo=CET)),
        ("1.6.2026, 08:00", datetime(2026, 6, 1, 8, 0, tzinfo=CEST)),
        ("12/9/2026 17:15", datetime(2026, 12, 9, 17, 15, tzinfo=CET)),
    ],
)
def test_parse_date(value: str, expected: datetime) -> None:
    assert parse_date(value) == expected


@pytest.mark.parametrize(
    ("value", "zone"),
    [
        ("3/29/2026, 1:59 AM", CET),  # summer time starts at 2:00 on 29 March 2026
        ("3/29/2026, 3:00 AM", CEST),
        ("10/25/2026, 2:59 AM", CEST),  # and ends at 3:00 on 25 October 2026
        ("10/25/2026, 3:00 AM", CET),
    ],
)
def test_summer_time_edges(value: str, zone: object) -> None:
    parsed = parse_date(value)
    assert parsed is not None
    assert parsed.tzinfo == zone


def test_no_date() -> None:
    assert parse_date("1 day") is None
