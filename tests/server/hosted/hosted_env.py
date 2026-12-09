"""Settings and a stand-in for Google's OIDC signing keys, shared by the hosted tests."""

from __future__ import annotations

import time

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

from olat_mcp.server.hosted.settings import HostedSettings

BASE = "https://olat-mcp-abc.a.run.app"
SCHEDULER = "keepalive@project.iam.gserviceaccount.com"
ENV = {
    "OLAT_MCP_BASE_URL": BASE + "/",
    "OLAT_MCP_OWNER_CODE": "owner-code-that-is-long-enough",
    "OLAT_MCP_SESSION_KEY": "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
    "OLAT_MCP_KEEPALIVE_SERVICE_ACCOUNT": SCHEDULER,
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
    """A Google-style OIDC token from the scheduler, with ``overrides`` applied."""
    now = int(time.time())
    claims = {
        "iss": "https://accounts.google.com",
        "aud": BASE,
        "email": SCHEDULER,
        "email_verified": True,
        "iat": now,
        "exp": now + 300,
        **overrides,
    }
    return jwt.encode(claims, SIGNING_KEY, algorithm="RS256")
