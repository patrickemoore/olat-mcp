"""Settings and stand-ins for Google (OIDC signing keys, billing APIs) for the hosted tests."""

from __future__ import annotations

import base64
import json
import time

import httpx
import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

from olat_mcp.server.hosted.budget import CREDENTIALS_URL
from olat_mcp.server.hosted.settings import HostedSettings

BASE = "https://olat-mcp-abc.a.run.app"
KEEPALIVE = "service-123@gcp-sa-monitoring-notification.iam.gserviceaccount.com"
BUDGET = "budget@project.iam.gserviceaccount.com"
ENV = {
    "OLAT_MCP_BASE_URL": BASE + "/",
    "OLAT_MCP_OWNER_CODE": "owner-code-that-is-long-enough",
    "OLAT_MCP_SESSION_KEY": "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
    "OLAT_MCP_KEEPALIVE_SERVICE_ACCOUNT": KEEPALIVE,
    "OLAT_MCP_BUDGET_SERVICE_ACCOUNT": BUDGET,
    "GOOGLE_CLOUD_PROJECT": "my-project",
}
SETTINGS = HostedSettings.from_env(ENV)
SIGNING_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


class StaticKeys(jwt.PyJWKClient):
    """Hands out the test signing key instead of fetching Google's."""

    def __init__(self) -> None:
        super().__init__("https://example.invalid/certs")

    def get_signing_key_from_jwt(self, token: str | bytes) -> jwt.PyJWK:
        del token
        jwk = jwt.algorithms.RSAAlgorithm.to_jwk(SIGNING_KEY.public_key(), as_dict=True)
        return jwt.PyJWK.from_dict(jwk, algorithm="RS256")


def oidc(**overrides: object) -> str:
    """A Google-style OIDC token from the uptime check, with ``overrides`` applied."""
    now = int(time.time())
    claims = {
        "iss": "https://accounts.google.com",
        "aud": BASE,
        "email": KEEPALIVE,
        "email_verified": True,
        "iat": now,
        "exp": now + 300,
        **overrides,
    }
    return jwt.encode(claims, SIGNING_KEY, algorithm="RS256")


OTHER_CALLERS = [
    (None, 401),
    ("Basic abc", 401),
    ("Bearer not-a-jwt", 403),
    (f"Bearer {oidc(email='someone@example.com')}", 403),
    (f"Bearer {oidc(email_verified=False)}", 403),
    (f"Bearer {oidc(iss='https://evil.example')}", 403),
]
"""Authorization headers (or none) that no Google-called route accepts, with the status."""
WRONG_AUDIENCE = (f"Bearer {oidc(aud='https://elsewhere.example')}", 403)
"""Refused by routes that check the audience (``/budget``), not by ``/keepalive``."""
AUDIENCE_CALLERS = [*OTHER_CALLERS, WRONG_AUDIENCE]


class FakeGoogle:
    """The metadata server and Cloud Billing API, recording what they were asked."""

    def __init__(self) -> None:
        self.requests: list[httpx.Request] = []
        self.billing_status = 200

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if str(request.url) == CREDENTIALS_URL:
            return httpx.Response(200, json={"access_token": "ya29.token", "expires_in": 3599})
        return httpx.Response(self.billing_status, json={})


def push(cost: float, budget: float = 5.0) -> dict[str, object]:
    """A Pub/Sub push envelope carrying a budget notification in USD."""
    notice = {"costAmount": cost, "budgetAmount": budget, "currencyCode": "USD"}
    data = base64.b64encode(json.dumps(notice).encode()).decode()
    return {"message": {"data": data, "messageId": "1"}, "subscription": "projects/p/s"}
