"""Read-only client for the OLAT web UI at lms.uzh.ch.

>>> async with OlatClient(KeychainSessionStore()) as olat:
...     courses = await olat.list_courses()
"""

from olat_mcp.client.assessment.api import AssessmentApi
from olat_mcp.client.base import node_url
from olat_mcp.client.courses.api import CoursesApi
from olat_mcp.client.documents.api import DocumentsApi
from olat_mcp.client.errors import (
    NotFoundError,
    OlatError,
    ReadOnlyViolationError,
    SessionExpiredError,
)
from olat_mcp.client.feeds.api import FeedsApi
from olat_mcp.client.folders.api import FoldersApi
from olat_mcp.client.forums.api import ForumsApi
from olat_mcp.client.session import Cookie, SessionState, SessionStore


class OlatClient(CoursesApi, DocumentsApi, FoldersApi, ForumsApi, FeedsApi, AssessmentApi):
    """Read-only OLAT client for the user whose session is in the given store."""


__all__ = [
    "Cookie",
    "NotFoundError",
    "OlatClient",
    "OlatError",
    "ReadOnlyViolationError",
    "SessionExpiredError",
    "SessionState",
    "SessionStore",
    "node_url",
]
