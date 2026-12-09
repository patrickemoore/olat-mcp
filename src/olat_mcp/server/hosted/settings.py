"""Configuration that the OpenTofu deployment passes in as environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass, fields
from typing import TYPE_CHECKING

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

if TYPE_CHECKING:
    from collections.abc import Mapping


def _variable(field: str) -> str:
    return field.upper() if field.startswith("google") else f"OLAT_MCP_{field.upper()}"


@dataclass(frozen=True)
class HostedSettings:
    """Settings of one student's Cloud Run service."""

    base_url: str
    github_client_id: str
    github_client_secret: str
    allowed_github_login: str
    session_key: str
    keepalive_service_account: str
    google_cloud_project: str

    @classmethod
    def from_env(cls, env: Mapping[str, str] = os.environ) -> HostedSettings:
        """Read ``OLAT_MCP_<FIELD>`` (and ``GOOGLE_CLOUD_PROJECT``); raise if any is missing."""
        names = {f.name: _variable(f.name) for f in fields(cls)}
        missing = [var for var in names.values() if not env.get(var)]
        if missing:
            msg = f"missing environment variables: {', '.join(missing)}"
            raise ValueError(msg)
        values = {name: env[var] for name, var in names.items()}
        values["base_url"] = values["base_url"].rstrip("/")
        return cls(**values)


def derive_key(secret: str, purpose: str) -> bytes:
    """A 32-byte key for ``purpose``, derived from the deployment's one secret."""
    hkdf = HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=purpose.encode())
    return hkdf.derive(secret.encode())
