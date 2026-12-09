from __future__ import annotations

from urllib.parse import parse_qs, urlsplit

from owner_fakes import BASE, OWNER, Server
from owner_flow import authorize, register

from olat_mcp.server.hosted.owner_auth.pairing import COOKIE, claude_link

AUTH = {"Authorization": f"Bearer {OWNER}"}


async def remember(server: Server) -> str:
    """Pair this test browser as the owner's; return where /remember sent it."""
    pair = await server.http.post("/pair", headers=AUTH)
    assert pair.status_code == 200
    url = pair.json()["url"]
    assert url.startswith(f"{BASE.rstrip('/')}/remember?ticket=")
    answer = await server.http.get(url)
    assert answer.status_code == 302
    cookie = answer.headers["set-cookie"]
    assert cookie.startswith(f"{COOKIE}=")
    assert "HttpOnly" in cookie
    assert "Secure" in cookie
    assert "samesite=lax" in cookie.lower()
    return answer.headers["location"]


async def test_pair_needs_the_owner_code() -> None:
    server = Server()
    assert (await server.http.post("/pair")).status_code == 401
    bad = {"Authorization": "Bearer nope"}
    assert (await server.http.post("/pair", headers=bad)).status_code == 401


async def test_remember_goes_on_to_claude() -> None:
    server = Server()
    location = await remember(server)
    assert location == claude_link(BASE.rstrip("/"))
    query = parse_qs(urlsplit(location).query)
    assert query["connectorUrl"] == [f"{BASE.rstrip('/')}/mcp"]


async def test_a_forged_ticket_sets_no_cookie() -> None:
    server = Server()
    answer = await server.http.get("/remember", params={"ticket": "forged"})
    assert answer.status_code == 400
    assert "set-cookie" not in answer.headers


async def test_remembered_browser_connects_without_the_code() -> None:
    server = Server()
    await remember(server)
    client_id = (await register(server.http))["client_id"]
    request = await authorize(server.http, client_id)
    page = await server.http.get("/consent", params={"request": request})
    assert "remembered as yours" in page.text
    assert 'name="owner_code"' not in page.text
    done = await server.http.post("/consent", data={"request": request})
    assert done.status_code == 302
    assert "code=" in done.headers["location"]


async def test_other_browsers_still_need_the_code() -> None:
    server = Server()
    client_id = (await register(server.http))["client_id"]
    request = await authorize(server.http, client_id)
    server.http.cookies.set(COOKIE, "forged")
    done = await server.http.post("/consent", data={"request": request})
    assert done.status_code == 401
