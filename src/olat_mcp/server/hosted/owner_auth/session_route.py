"""Lets the student's laptop or browser push or clear the OLAT session with the owner code."""

from __future__ import annotations

from typing import TYPE_CHECKING

from starlette.concurrency import run_in_threadpool
from starlette.responses import Response
from starlette.routing import Route

from olat_mcp.client.auth.browser import SignInError
from olat_mcp.client.session import SessionState
from olat_mcp.server.hosted.owner_auth.check import Verdict
from olat_mcp.server.hosted.owner_auth.cors import allow, preflight_route

if TYPE_CHECKING:
    from collections.abc import Awaitable, Callable

    from starlette.requests import Request

    from olat_mcp.client.session import Cookie, SessionStore
    from olat_mcp.server.hosted.owner_auth.check import OwnerCheck

MAX_BODY = 64 * 1024  # a session is a handful of cookies
SIGNED_OUT = "OLAT says this session is signed out. Sign in to lms.uzh.ch and try again."

# Checks a session against OLAT and returns it with refreshed cookies, or raises SignInError.
type Verifier = Callable[[SessionState], Awaitable[SessionState]]


class SessionRoutes:
    """POST /session saves the session in the body, DELETE /session clears it."""

    def __init__(self, store: SessionStore, check: OwnerCheck, verify: Verifier) -> None:
        """Keep sessions in ``store`` once ``verify`` passes; admit callers that pass ``check``."""
        self._store = store
        self._check = check
        self._verify = verify

    def routes(self) -> list[Route]:
        """The /session routes."""
        return [
            Route("/session", self.push, methods=["POST"]),
            Route("/session", self.clear, methods=["DELETE"]),
            preflight_route("/session"),
        ]

    async def push(self, request: Request) -> Response:
        """Save the :meth:`SessionState.to_json` body if OLAT accepts it: 204, 400, 401, 422, 429.

        A signed-out session never replaces a working one.
        """
        denied = await deny(self._check, request)
        if denied is not None:
            return allow(denied)
        state = parse_session(await request.body())
        if state is None:
            return allow(Response("Body must be a session as olat-mcp writes it.", status_code=400))
        try:
            state = await self._verify(state)
        except SignInError:
            return allow(Response(SIGNED_OUT, status_code=422))
        await run_in_threadpool(self._store.save, state)
        return allow(Response(status_code=204))

    async def clear(self, request: Request) -> Response:
        """Forget the stored session (``olat-mcp logout``): 204, 401 or 429."""
        denied = await deny(self._check, request)
        if denied is not None:
            return allow(denied)
        await run_in_threadpool(self._store.clear)
        return allow(Response(status_code=204))


async def deny(check: OwnerCheck, request: Request) -> Response | None:
    """401 or 429 unless the request carries the owner code as a bearer token."""
    scheme, _, code = request.headers.get("authorization", "").partition(" ")
    verdict = await check.check(code if scheme.lower() == "bearer" else "")
    if verdict is Verdict.LOCKED:
        return Response("Too many wrong owner codes.", status_code=429)
    if verdict is Verdict.WRONG:
        return Response(status_code=401, headers={"WWW-Authenticate": "Bearer"})
    return None


def parse_session(body: bytes) -> SessionState | None:
    """Read a session, or None unless it is exactly what :meth:`SessionState.to_json` writes."""
    if len(body) > MAX_BODY:
        return None
    try:
        state = SessionState.from_json(body.decode())
    except (ValueError, TypeError, KeyError, AttributeError):
        return None
    fields = [state.window_id] + [v for c in state.cookies for v in _cookie_fields(c)]
    return state if all(isinstance(v, str) for v in fields) else None


def _cookie_fields(cookie: Cookie) -> tuple[object, ...]:
    return (cookie.name, cookie.value, cookie.domain, cookie.path)
