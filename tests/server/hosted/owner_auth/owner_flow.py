"""Steps of the OAuth flow, as a client and a browser would take them."""

from __future__ import annotations

import base64
import hashlib
import secrets
from typing import TYPE_CHECKING, Any
from urllib.parse import parse_qs, urlsplit

from owner_fakes import OWNER, REDIRECT

if TYPE_CHECKING:
    import httpx

VERIFIER = secrets.token_urlsafe(48)
CHALLENGE = base64.urlsafe_b64encode(hashlib.sha256(VERIFIER.encode()).digest()).rstrip(b"=")


def query(url: str) -> dict[str, str]:
    return {k: v[0] for k, v in parse_qs(urlsplit(url).query).items()}


async def register(http: httpx.AsyncClient, **metadata: Any) -> dict[str, Any]:  # noqa: ANN401
    body = {"redirect_uris": [REDIRECT], "token_endpoint_auth_method": "none", **metadata}
    response = await http.post("/register", json=body)
    assert response.status_code == 201, response.text
    client: dict[str, Any] = response.json()
    return client


async def authorize(http: httpx.AsyncClient, client_id: str, redirect: str = REDIRECT) -> str:
    """Return the sealed pending request from the consent redirect."""
    params = {
        "response_type": "code",
        "client_id": client_id,
        "redirect_uri": redirect,
        "code_challenge": CHALLENGE.decode(),
        "code_challenge_method": "S256",
        "state": "st4te",
    }
    response = await http.get("/authorize", params=params)
    assert response.status_code == 302, response.text
    assert response.headers["location"].startswith("https://olat.example.run.app/consent?")
    return query(response.headers["location"])["request"]


async def consent(http: httpx.AsyncClient, request: str, code: str = OWNER) -> httpx.Response:
    return await http.post("/consent", data={"request": request, "owner_code": code})


async def get_code(http: httpx.AsyncClient, client_id: str) -> str:
    response = await consent(http, await authorize(http, client_id))
    assert response.status_code == 302
    args = query(response.headers["location"])
    assert args["state"] == "st4te"
    return args["code"]


async def exchange(http: httpx.AsyncClient, client_id: str, code: str) -> httpx.Response:
    form = {
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": REDIRECT,
        "code_verifier": VERIFIER,
        "client_id": client_id,
    }
    return await http.post("/token", data=form)


async def refresh(
    http: httpx.AsyncClient, client_id: str, token: str, **extra: str
) -> httpx.Response:
    form = {"grant_type": "refresh_token", "refresh_token": token, "client_id": client_id}
    return await http.post("/token", data={**form, **extra})
