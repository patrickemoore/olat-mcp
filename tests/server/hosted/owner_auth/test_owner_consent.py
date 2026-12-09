from __future__ import annotations

import time

from owner_fakes import KEY, OWNER, REDIRECT, Server
from owner_flow import authorize, consent, register

from olat_mcp.server.hosted.owner_auth.keys import TOKENS, derive_key
from olat_mcp.server.hosted.owner_auth.seal import Sealer


async def test_page_names_client_and_redirect_host_safely() -> None:
    server = Server()
    client_id = (await register(server.http, client_name='<script>x</script>"'))["client_id"]
    request = await authorize(server.http, client_id)
    page = await server.http.get("/consent", params={"request": request})
    assert page.status_code == 200
    assert "Connect to your olat-mcp" in page.text
    assert "&lt;script&gt;x&lt;/script&gt;&quot;" in page.text
    assert "<script>" not in page.text
    assert '<span class="host">claude.ai</span>' in page.text
    assert 'type="password" name="owner_code"' in page.text
    csp = page.headers["content-security-policy"]
    assert csp.startswith("default-src 'none'; style-src 'unsafe-inline';")
    assert csp.endswith("form-action 'self' https://claude.ai")
    assert page.headers["x-frame-options"] == "DENY"
    assert page.headers["referrer-policy"] == "no-referrer"
    assert page.headers["cache-control"] == "no-store"


async def test_unnamed_client_with_app_scheme_redirect() -> None:
    server = Server()
    app_redirect = "com.example.app:/callback"
    client_id = (await register(server.http, redirect_uris=[app_redirect]))["client_id"]
    page = await server.http.get(
        "/consent", params={"request": await authorize(server.http, client_id, app_redirect)}
    )
    assert f"<strong>{client_id}</strong>" in page.text
    assert f'<span class="host">{app_redirect}</span>' in page.text
    assert page.headers["content-security-policy"].endswith("'self' com.example.app:")


async def test_wrong_code_rerenders_with_error() -> None:
    server = Server()
    request = await authorize(server.http, (await register(server.http))["client_id"])
    wrong = await consent(server.http, request, "not-the-owner-code")
    assert wrong.status_code == 401
    assert "That owner code is not right." in wrong.text
    assert f'value="{request}"' in wrong.text
    assert (await consent(server.http, request)).status_code == 302


async def test_lockout_after_ten_failures() -> None:
    server = Server()
    request = await authorize(server.http, (await register(server.http))["client_id"])
    for _ in range(10):
        assert (await consent(server.http, request, "guess")).status_code == 401
    locked = await consent(server.http, request)
    assert locked.status_code == 429
    assert "Too many wrong owner codes" in locked.text
    session = await server.http.delete("/session", headers={"Authorization": f"Bearer {OWNER}"})
    assert session.status_code == 429


async def test_expired_forged_or_orphaned_requests_are_refused() -> None:
    server = Server()
    client_id = (await register(server.http))["client_id"]
    old = Sealer(derive_key(KEY, TOKENS), clock=lambda: time.time() - 601)
    claims = {"client_id": client_id, "redirect_uri": REDIRECT, "state": None}
    orphan = Sealer(derive_key(KEY, TOKENS)).seal("request", {**claims, "client_id": "gone"})
    for request in (old.seal("request", claims), "forged", "é", orphan):
        page = await server.http.get("/consent", params={"request": request})
        assert page.status_code == 400
        assert "expired or is not valid" in page.text
        assert (await consent(server.http, request)).status_code == 400
