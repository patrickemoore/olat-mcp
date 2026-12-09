"""Remembers the owner's browser, so connecting Claude needs no typed owner code.

``olat-mcp login --to`` already holds the owner code. After saving the session it asks
``POST /pair`` for a two-minute ticket and opens ``/remember?ticket=...`` in the default
browser (the setup page does the same in the student's browser). That sets a sealed,
HttpOnly, SameSite=Lax cookie and forwards to Claude's "Add custom connector" dialog; the
consent page then only asks the owner to click Connect.
"""

from __future__ import annotations

from typing import TYPE_CHECKING
from urllib.parse import quote

from starlette.responses import JSONResponse, RedirectResponse, Response
from starlette.routing import Route

from olat_mcp.server.hosted.owner_auth.cors import allow, preflight_route
from olat_mcp.server.hosted.owner_auth.page import error_page
from olat_mcp.server.hosted.owner_auth.seal import TTL
from olat_mcp.server.hosted.owner_auth.session_route import deny

if TYPE_CHECKING:
    from starlette.requests import Request

    from olat_mcp.server.hosted.owner_auth.check import OwnerCheck
    from olat_mcp.server.hosted.owner_auth.seal import Sealer

COOKIE = "olat_mcp_owner"
STALE = "This link has expired. Run olat-mcp login again, or type your owner code in Claude."


def claude_link(base_url: str) -> str:
    """Claude's "Add custom connector" dialog, filled in with this instance."""
    target = quote(f"{base_url}/mcp", safe="")
    return (
        "https://claude.ai/customize/connectors?modal=add-custom-connector"
        f"&connectorName=OLAT&connectorUrl={target}"
    )


def remembered(sealer: Sealer, request: Request) -> bool:
    """Whether ``request`` comes from a browser that ``/remember`` marked as the owner's."""
    return sealer.unseal("browser", request.cookies.get(COOKIE, "")) is not None


class PairRoutes:
    """POST /pair hands the laptop a ticket; GET /remember trades it for the cookie."""

    def __init__(self, sealer: Sealer, check: OwnerCheck, base_url: str) -> None:
        """Seal with ``sealer``; admit /pair callers that pass ``check``."""
        self._sealer = sealer
        self._check = check
        self._base = base_url.rstrip("/")

    def routes(self) -> list[Route]:
        """The /pair and /remember routes."""
        return [
            Route("/pair", self.pair, methods=["POST"]),
            Route("/remember", self.remember, methods=["GET"]),
            preflight_route("/pair"),
        ]

    async def pair(self, request: Request) -> Response:
        """The /remember URL with a fresh ticket: 200, 401 or 429."""
        if denied := await deny(self._check, request):
            return allow(denied)
        ticket = self._sealer.seal("ticket", {})
        return allow(JSONResponse({"url": f"{self._base}/remember?ticket={ticket}"}))

    async def remember(self, request: Request) -> Response:
        """Set the owner cookie and go on to Claude, if the ticket is still good."""
        if self._sealer.unseal("ticket", request.query_params.get("ticket", "")) is None:
            return error_page(STALE)
        response = RedirectResponse(claude_link(self._base), status_code=302)
        cookie = self._sealer.seal("browser", {})
        age = TTL["browser"]
        response.set_cookie(COOKIE, cookie, max_age=age, httponly=True, secure=True, samesite="lax")
        response.headers["Referrer-Policy"] = "no-referrer"
        return response
