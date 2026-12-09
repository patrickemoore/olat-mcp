from datetime import datetime

from helpers import course_page, fixture

from olat_mcp.client.assessment.parse import Result, Step, parse_result, parse_steps
from olat_mcp.client.parsing.dates import CEST, CET

TASK = course_page(fixture("task.html"))


def test_steps_with_deadlines() -> None:
    assert parse_steps(TASK) == [
        Step(
            "Task assignment",
            "Done",
            "Closed | 11/13/2020, 11:59 PM",
            datetime(2020, 11, 13, 23, 59, tzinfo=CET),
            "",
        ),
        Step(
            "Task submission",
            "Open",
            "1 day | Ends at Thursday, 1/15/2099, 2:00 PM",
            datetime(2099, 1, 15, 14, 0, tzinfo=CET),
            "Extended submission",
        ),
        Step("Return and feedback", "Not available", "", None, ""),
        Step("Grading", "Done", "", None, ""),
    ]


def test_result_with_comment() -> None:
    assert parse_result(TASK) == Result(
        "Assessed",
        {"Success status": "Passed", "Attempts": "2"},
        "- Clear write-up\n- Tests pass\nGrade: 5.5",
    )


def test_pages_without_a_task() -> None:
    page = course_page("<p>Just text.</p>")
    assert parse_steps(page) == []
    assert parse_result(page) is None
    assert parse_result("<html></html>") is None


def test_summer_time() -> None:
    page = course_page(fixture("task.html").replace("11/13/2020", "6/1/2020"))
    assert parse_steps(page)[0].due == datetime(2020, 6, 1, 23, 59, tzinfo=CEST)
