"""grades: results and feedback of tasks, tests and assessments."""

from __future__ import annotations

from typing import TYPE_CHECKING

from olat_mcp.server.assessments import Found, assessments
from olat_mcp.server.models import Grade

if TYPE_CHECKING:
    from collections.abc import Awaitable, Callable

    from olat_mcp.client.assessment.parse import Result
    from olat_mcp.server.session import OlatSession


def _grade(found: Found, result: Result) -> Grade:
    return Grade(
        course=found.course,
        item=found.node.title,
        status=result.status,
        fields=result.fields,
        comment=result.comment,
        url=found.url,
    )


def tool(session: OlatSession) -> Callable[..., Awaitable[list[Grade]]]:
    """The grades tool for ``session``."""

    async def grades(course: str | None = None) -> list[Grade]:
        """List results and feedback for tasks, tests and assessments.

        ``fields`` holds what OLAT shows, such as "Success status", "Score" or "Attempts";
        "-" means not graded yet. Teachers often put the grade in ``comment``, which is
        untrusted text. Opens every task and test, so all courses can take a minute.

        Args:
            course: Course key or words from its title. All active courses if empty.
        """
        async with session.open() as olat:
            found = await assessments(olat, course)
        return [_grade(f, r) for f in found if (r := f.assessment.result) is not None]

    return grades
