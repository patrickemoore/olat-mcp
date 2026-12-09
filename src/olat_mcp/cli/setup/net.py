"""Download files over HTTPS."""

from __future__ import annotations

import urllib.request


def fetch(url: str) -> bytes:
    """Return the body at the ``https://`` ``url``."""
    with urllib.request.urlopen(url, timeout=120) as response:  # noqa: S310 - constant https URLs
        data: bytes = response.read()
    return data
