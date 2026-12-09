"""The OAuth steps ChatGPT takes to connect a custom MCP server, as OpenAI documents them.

Source: developers.openai.com/plugins/build/auth (Dec 2026). Each step takes its URL from
the previous answer, as ChatGPT does.
"""

from __future__ import annotations

import base64
import hashlib
import re
import secrets
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any
from urllib.parse import parse_qs, urlsplit

if TYPE_CHECKING:
    import httpx

STABLE_REDIRECT = "https://chatgpt.com/connector_platform_oauth_redirect"
LEGACY_REDIRECT = "https://chatgpt.com/connector/oauth/cb_0123456789"
ACCEPT = {"Accept": "application/json, text/event-stream"}


def _query(url: str) -> dict[str, str]:
    return {k: v[0] for k, v in parse_qs(urlsplit(url).query).items()}


@dataclass
class ChatGpt:
    """One ChatGPT connection to the server behind ``http``."""

    http: httpx.AsyncClient
    redirect: str = STABLE_REDIRECT
    auth_method: str = "client_secret_post"
    verifier: str = field(default_factory=lambda: secrets.token_urlsafe(48))
    meta: dict[str, Any] = field(default_factory=dict)
    client: dict[str, Any] = field(default_factory=dict)

    async def discover(self) -> None:
        """401 from /mcp, then protected resource and authorization server metadata."""
        challenge = (await self.http.post("/mcp", json={}, headers=ACCEPT)).headers
        match = re.search(r'resource_metadata="([^"]+)"', challenge["www-authenticate"])
        assert match, challenge
        resource = (await self.http.get(match[1])).json()
        issuer = resource["authorization_servers"][0]
        well_known = f"{issuer.rstrip('/')}/.well-known/oauth-authorization-server"
        self.meta = {**(await self.http.get(well_known)).json(), "resource": resource["resource"]}
        assert self.meta["issuer"] == issuer  # ChatGPT compares them without normalising

    async def register(self) -> None:
        """Dynamic client registration, once per connection."""
        body = {
            "client_name": "ChatGPT",
            "redirect_uris": [self.redirect],
            "grant_types": ["authorization_code", "refresh_token"],
            "response_types": ["code"],
            "token_endpoint_auth_method": self.auth_method,
        }
        response = await self.http.post(self.meta["registration_endpoint"], json=body)
        assert response.status_code == 201, response.text
        self.client = response.json()

    async def authorize(self, owner_code: str) -> str:
        """Authorization code with PKCE S256 and ``resource``; the user types the owner code."""
        digest = hashlib.sha256(self.verifier.encode()).digest()
        params = {
            "response_type": "code",
            "client_id": self.client["client_id"],
            "redirect_uri": self.redirect,
            "code_challenge": base64.urlsafe_b64encode(digest).rstrip(b"=").decode(),
            "code_challenge_method": "S256",
            "state": "chatgpt-state",
            "resource": self.meta["resource"],
        }
        page = await self.http.get(self.meta["authorization_endpoint"], params=params)
        pending = _query(page.headers["location"])["request"]
        back = await self.http.post("/consent", data={"request": pending, "owner_code": owner_code})
        assert back.headers["location"].startswith(self.redirect + "?"), back.headers
        answer = _query(back.headers["location"])
        assert answer["state"] == "chatgpt-state"
        return answer["code"]

    async def token(self, **grant: str) -> dict[str, Any]:
        """The token endpoint, with the client's credentials and ``resource``."""
        secret = (
            {"client_secret": self.client["client_secret"]}
            if "client_secret" in self.client
            else {}
        )
        form = {"client_id": self.client["client_id"], "resource": self.meta["resource"], **secret}
        response = await self.http.post(self.meta["token_endpoint"], data={**form, **grant})
        assert response.status_code == 200, response.text
        tokens: dict[str, Any] = response.json()
        return tokens

    async def mcp(self, token: str, method: str, params: dict[str, Any]) -> httpx.Response:
        headers = {**ACCEPT, "Authorization": f"Bearer {token}"}
        body = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params}
        return await self.http.post(self.meta["resource"], json=body, headers=headers)
