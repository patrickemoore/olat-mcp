"""HTTP helpers for ``ts_container_smoke.py``: plain requests and the owner-code OAuth flow."""

import base64
import hashlib
import http.client
import json
import sys
from email.message import Message
from http import HTTPStatus
from urllib.parse import parse_qs, urlencode, urlsplit

PORT = 18081  # on the host; the server listens on its default 8080 in the container
BASE = f"http://127.0.0.1:{PORT}"
OWNER = "owner-code-that-is-long-enough"
REDIRECT = "https://claude.ai/api/mcp/auth_callback"
VERIFIER = "smoke-verifier-" + "v" * 40
MCP = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
FORM = {"Content-Type": "application/x-www-form-urlencoded"}

Reply = tuple[int, Message, bytes]


def send(path: str, body: bytes | None = None, head: dict[str, str] | None = None) -> Reply:
    """GET ``path`` on the container, or POST ``body`` when given; never via a proxy."""
    connection = http.client.HTTPConnection("127.0.0.1", PORT, timeout=5)
    try:
        connection.request("GET" if body is None else "POST", path, body, head or {})
        response = connection.getresponse()
        return response.status, response.headers, response.read()
    finally:
        connection.close()


def expect(message: str, *, ok: bool) -> None:
    """Print ``message`` as passed, or raise it as the failure."""
    if not ok:
        raise RuntimeError(message)
    sys.stdout.write(f"ok   {message}\n")


def _follow(path: str, query: dict[str, str], *, post: bool = False) -> dict[str, list[str]]:
    data = urlencode(query)
    status, headers, _ = send(path, data.encode(), FORM) if post else send(f"{path}?{data}")
    expect(f"{path} redirects ({status})", ok=status == HTTPStatus.FOUND)
    return parse_qs(urlsplit(headers.get("Location", "")).query)


def token() -> str:
    """An access token, got as Claude would: register, authorize, consent, exchange."""
    meta = json.dumps({"redirect_uris": [REDIRECT], "token_endpoint_auth_method": "none"})
    client = json.loads(send("/register", meta.encode(), MCP)[2])["client_id"]
    hashed = base64.urlsafe_b64encode(hashlib.sha256(VERIFIER.encode()).digest())
    query = {"response_type": "code", "client_id": client, "redirect_uri": REDIRECT, "state": "s"}
    query |= {"code_challenge": hashed.decode().rstrip("="), "code_challenge_method": "S256"}
    sealed = _follow("/authorize", query)["request"][0]
    code = _follow("/consent", {"request": sealed, "owner_code": OWNER}, post=True)["code"][0]
    form = {"grant_type": "authorization_code", "code": code, "client_id": client}
    form |= {"redirect_uri": REDIRECT, "code_verifier": VERIFIER}
    return str(json.loads(send("/token", urlencode(form).encode(), FORM)[2])["access_token"])
