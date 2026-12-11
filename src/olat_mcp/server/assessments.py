"""Walks the user's courses for task, test and assessment nodes and reads each one."""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

from olat_mcp.client import node_url
from olat_mcp.client.assessment.api import ASSESSABLE
from olat_mcp.server.session import course_key

if TYPE_CHECKING:
    from olat_mcp.client import OlatClient
    from olat_mcp.client.assessment.api import Assessment
    from olat_mcp.client.courses.parse import TreeNode


@dataclass(frozen=True, slots=True)
class Found:
    """One assessable node and what it shows."""

    course: str
    node: TreeNode
    url: str
    assessment: Assessment


async def assessments(olat: OlatClient, course: str | None) -> list[Found]:
    """Every assessable node of ``course``, or of all active courses if None."""
    keys = (
        [await course_key(olat, course)] if course else [c.key for c in await olat.list_courses()]
    )
    found: list[Found] = []
    for key in keys:
        tree = await olat.course_tree(key)
        title = tree[0].title if tree else key
        for node in (n for n in tree if n.type in ASSESSABLE):
            url = node_url(key, node.id)
            found.append(Found(title, node, url, await olat.assessment(key, node.id)))
    return found
