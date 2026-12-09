"""The consent step: every authorization waits here for the owner code."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from mcp.server.auth.provider import construct_redirect_uri
from starlette.responses import RedirectResponse, Response
from starlette.routing import Route

from olat_mcp.server.hosted.owner_auth.check import Verdict
from olat_mcp.server.hosted.owner_auth.page import consent_page, error_page
from olat_mcp.server.hosted.owner_auth.pairing import remembered

if TYPE_CHECKING:
    from starlette.requests import Request

    from olat_mcp.server.hosted.owner_auth.check import OwnerCheck
    from olat_mcp.server.hosted.owner_auth.clients import ClientRegistry
    from olat_mcp.server.hosted.owner_auth.tokens import TokenMint

EXPIRED = "This sign-in link has expired or is not valid. Start again from your app."
WRONG = "That owner code is not right."
LOCKED = "Too many wrong owner codes. Try again in 15 minutes."


class ConsentRoutes:
    """GET shows the consent page, POST checks the owner code and issues the code."""

    def __init__(self, mint: TokenMint, clients: ClientRegistry, check: OwnerCheck) -> None:
        """Issue codes with ``mint``; name clients from ``clients``."""
        self._sealer = mint.sealer
        self._mint = mint
        self._clients = clients
        self._check = check

    def routes(self) -> list[Route]:
        """The /consent routes."""
        return [
            Route("/consent", self.show, methods=["GET"]),
            Route("/consent", self.submit, methods=["POST"]),
        ]

    async def show(self, request: Request) -> Response:
        """Render the page for the sealed request in the query string."""
        sealed = request.query_params.get("request", "")
        found = self._open(sealed)
        owner = remembered(self._sealer, request)
        return _page(sealed, *found, owner=owner) if found else error_page(EXPIRED)

    async def submit(self, request: Request) -> Response:
        """Redirect back to the client with a code if the owner code is right."""
        form = await request.form()
        sealed, given = str(form.get("request", "")), str(form.get("owner_code", ""))
        found = self._open(sealed)
        if found is None:
            return error_page(EXPIRED)
        owner = remembered(self._sealer, request)
        verdict = Verdict.OK if owner else await self._check.check(given)
        if verdict is not Verdict.OK:
            error, status = (LOCKED, 429) if verdict is Verdict.LOCKED else (WRONG, 401)
            return _page(sealed, *found, error=error, status=status)
        pending = found[0]
        code = self._mint.issue_code(_without_seal_claims(pending))
        target = construct_redirect_uri(pending["redirect_uri"], code=code, state=pending["state"])
        return RedirectResponse(target, status_code=302)

    def _open(self, sealed: str) -> tuple[dict[str, Any], str] | None:
        """The pending request and the client's display name, if both still exist."""
        pending = self._sealer.unseal("request", sealed)
        client = self._clients.get(pending["client_id"]) if pending else None
        if pending is None or client is None:
            return None
        return pending, client.client_name or pending["client_id"]


def _page(  # noqa: PLR0913 - the page's fields
    sealed: str,
    pending: dict[str, Any],
    name: str,
    *,
    owner: bool = False,
    error: str = "",
    status: int = 200,
) -> Response:
    return consent_page(
        client=name,
        redirect_uri=pending["redirect_uri"],
        request=sealed,
        error=error,
        status=status,
        owner=owner,
    )


def _without_seal_claims(claims: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in claims.items() if k not in {"kind", "jti", "exp"}}
