from __future__ import annotations

import httpx
import pytest
import respx

from olat_mcp.client.auth.browser import SignInError
from olat_mcp.client.auth.verify import verify
from olat_mcp.client.session import Cookie, SessionState

BASE = "https://lms.uzh.ch"
STATE = SessionState([Cookie("JSESSIONID", "abc")], window_id="7")


async def test_verify_returns_refreshed_cookies() -> None:
    with respx.mock(base_url=BASE) as router:
        router.get(url__startswith=f"{BASE}/auth/MyCoursesSite/0").respond(
            200,
            text="<body class='o_body'></body>",
            headers={"set-cookie": "JSESSIONID=new; Path=/"},
        )
        state = await verify(STATE)
    assert [(c.name, c.value) for c in state.cookies] == [("JSESSIONID", "new")]


@pytest.mark.parametrize(
    ("response", "error"),
    [
        (httpx.Response(200, text="<body class='o_dmz'></body>"), "signed the session out"),
        (httpx.Response(403), "HTTP 403"),
    ],
)
async def test_verify_rejects_unusable_sessions(response: httpx.Response, error: str) -> None:
    with respx.mock(base_url=BASE) as router:
        router.get(url__startswith=f"{BASE}/auth/").mock(return_value=response)
        with pytest.raises(SignInError, match=error):
            await verify(STATE)


async def test_verify_needs_cookies() -> None:
    with pytest.raises(SignInError, match="no cookies"):
        await verify(SessionState([]))
