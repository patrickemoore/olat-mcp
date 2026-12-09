"""Lets the setup page and the browser extension call /session and /pair from a browser.

Both routes authenticate with the owner code as a bearer token, never with cookies, so any
origin may call them: a page without the code gets 401 like any other caller.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from starlette.responses import Response
from starlette.routing import Route

if TYPE_CHECKING:
    from starlette.requests import Request

HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "POST, DELETE",
    "Access-Control-Max-Age": "600",
}


async def preflight(_request: Request) -> Response:
    """Answer a browser's CORS preflight."""
    return Response(status_code=204, headers=HEADERS)


def allow(response: Response) -> Response:
    """``response`` with the header that lets a browser page read it."""
    response.headers["Access-Control-Allow-Origin"] = "*"
    return response


def preflight_route(path: str) -> Route:
    """An OPTIONS route for ``path``."""
    return Route(path, preflight, methods=["OPTIONS"])
