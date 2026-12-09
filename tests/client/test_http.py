from __future__ import annotations

import json
from typing import TYPE_CHECKING

import httpx
import pytest
import respx
from helpers import BASE, fixture

from olat_mcp.client.errors import OlatError, ReadOnlyViolationError, SessionExpiredError
from olat_mcp.client.events import FormEvent
from olat_mcp.client.http import OlatHttp
from olat_mcp.client.session import SessionState

if TYPE_CHECKING:
    from collections.abc import AsyncIterator

FORM = "<form id='ofo_2' action='/auth/x/'></form>"
DOWNLOAD = FormEvent("ofo_2", "u", "2", {"download": "1"})
type Mocked = tuple[OlatHttp, respx.MockRouter]


@pytest.fixture
async def mocked() -> AsyncIterator[Mocked]:
    with respx.mock(base_url=BASE) as router:
        http = OlatHttp(SessionState([]), min_interval=0.01)
        yield http, router
        await http.aclose()


async def test_page_errors(mocked: Mocked) -> None:
    http, router = mocked
    route = router.get("/auth/MyCoursesSite/0").respond(text=fixture("signed_out.html"))
    with pytest.raises(SessionExpiredError):
        await http.get_page("/auth/MyCoursesSite/0")
    route.respond(status_code=500)
    with pytest.raises(OlatError, match="HTTP 500"):
        await http.get_page("/auth/MyCoursesSite/0")
    route.respond(status_code=302, headers={"location": "/auth/MyCoursesSite/0"})
    with pytest.raises(OlatError, match="too many redirects"):
        await http.get_page("/auth/MyCoursesSite/0")
    route.respond(status_code=302, headers={"location": "/auth/1%3A2%3Alogout/"})
    with pytest.raises(ReadOnlyViolationError):
        await http.get_page("/auth/MyCoursesSite/0")


async def test_post_event_answers(mocked: Mocked) -> None:
    http, router = mocked
    route = router.post("/auth/x/").respond(text=fixture("signed_out.html"))
    with pytest.raises(SessionExpiredError):
        await http.post_event(FORM, DOWNLOAD)
    route.respond(text="<html>oops</html>")
    with pytest.raises(OlatError, match="AJAX"):
        await http.post_event(FORM, DOWNLOAD)
    route.respond(text=json.dumps({"cmds": []}))
    assert await http.post_event(FORM, DOWNLOAD) == {"cmds": []}
    assert route.calls[-1].request.headers["x-requested-with"] == "XMLHttpRequest"


async def test_resource_errors(mocked: Mocked) -> None:
    http, router = mocked
    router.get("/m/x").respond(status_code=404)
    with pytest.raises(httpx.HTTPStatusError):
        await http.get_resource("/m/x")
