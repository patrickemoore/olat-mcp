"""Assessment calls: the steps and the result shown on an assessable node."""

from __future__ import annotations

from dataclasses import dataclass

from olat_mcp.client.assessment.parse import Result, Step, parse_result, parse_steps
from olat_mcp.client.base import ClientBase, node_path

# Node types (see courses.parse.NODE_TYPES) that can carry deadlines or results.
ASSESSABLE = frozenset({"task", "test", "self-test", "assessment", "survey"})


@dataclass(frozen=True, slots=True)
class Assessment:
    """What an assessable node shows the student."""

    steps: list[Step]
    result: Result | None


class AssessmentApi(ClientBase):
    """Tasks, tests and assessment nodes."""

    async def assessment(self, course: str, node: str) -> Assessment:
        """The task steps (with deadlines) and the performance summary of a node."""
        _, html = await self._http.get_page(node_path(course, node))
        return Assessment(parse_steps(html), parse_result(html))
