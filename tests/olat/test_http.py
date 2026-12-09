from __future__ import annotations

import json
from typing import TYPE_CHECKING

import httpx
import pytest
import respx
from conftest import fixture

from olat_mcp.olat.errors import OlatError, ReadOnlyViolationError, SessionExpiredError
from olat_mcp.olat.events import ComponentEvent, FormEvent
from olat_mcp.olat.http import OlatHttp, check_safe_get, command_redirect
from olat_mcp.olat.session import SessionState

if TYPE_CHECKING:
    from collections.abc import AsyncIterator

BASE = "https://lms.uzh.ch"
FORM = (
    '<form id="ofo_1" action="ACTION"><input name="_csrf" value="t"></form>'
    "<form id='ofo_2' action='/auth/x/'></form>"
)


@pytest.mark.parametrize(
    "url",
    [
        "/auth/RepositoryEntry/1/CourseNode/2",
        "https://lms.uzh.ch/m/abc/file.pdf",
        "/rss/personal/a/b/olat.rss",
        "/auth/MyCoursesSite/0?oow=1",
    ],
)
def test_safe_gets(url: str) -> None:
    assert check_safe_get(url).startswith("/")


@pytest.mark.parametrize(
    "url",
    [
        "/auth/1%3A1%3A123%3A2%3A0%3Acid%3Alogout/",
        "/auth/9:1:1:2:1/",
        "/dmz/",
        "/restapi/api/version",
        "https://evil.example/auth/RepositoryEntry/1",
    ],
)
def test_unsafe_gets(url: str) -> None:
    with pytest.raises(ReadOnlyViolationError):
        check_safe_get(url)


def test_command_redirect_absent() -> None:
    assert command_redirect({"cmds": [{"cmd": 5, "cda": {}}, {"cmd": 2}]}) is None


@pytest.fixture
async def mocked() -> AsyncIterator[tuple[OlatHttp, respx.MockRouter]]:
    with respx.mock(base_url=BASE) as router:
        async with OlatHttp(SessionState([]), min_interval=0.01) as http:
            yield http, router


async def test_signed_out_and_errors(mocked: tuple[OlatHttp, respx.MockRouter]) -> None:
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


async def test_post_event_checks(mocked: tuple[OlatHttp, respx.MockRouter]) -> None:
    http, router = mocked
    download = FormEvent("ofo_1", "u", "2", {"download": "1"})
    with pytest.raises(ReadOnlyViolationError):
        await http.post_event(FORM, FormEvent("ofo_1", "u", "2", {"delete": "1"}))
    with pytest.raises(OlatError, match="not found"):
        await http.post_event(FORM, FormEvent("ofo_9", "u", "2", {"download": "1"}))
    with pytest.raises(ReadOnlyViolationError):
        await http.post_event(FORM.replace("ACTION", "https://evil.example/"), download)
    with pytest.raises(ReadOnlyViolationError):
        await http.post_event("", ComponentEvent("/dmz/x", {"taid": "1"}))

    route = router.post("/auth/x/").respond(text=fixture("signed_out.html"))
    with pytest.raises(SessionExpiredError):
        await http.post_event(FORM, FormEvent("ofo_2", "u", "2", {"download": "1"}))
    route.respond(text="<html>oops</html>")
    with pytest.raises(OlatError, match="AJAX"):
        await http.post_event(FORM, FormEvent("ofo_2", "u", "2", {"download": "1"}))
    route.respond(text=json.dumps({"cmds": []}))
    result = await http.post_event(FORM, FormEvent("ofo_2", "u", "2", {"download": "1"}))
    assert result == {"cmds": []}
    assert "_csrf=&" in route.calls[-1].request.content.decode()


async def test_resource_errors(mocked: tuple[OlatHttp, respx.MockRouter]) -> None:
    http, router = mocked
    router.get("/m/x").respond(status_code=404)
    with pytest.raises(httpx.HTTPStatusError):
        await http.get_resource("/m/x")
