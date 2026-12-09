from __future__ import annotations

import io
import json
import urllib.request
from email.message import Message
from typing import TYPE_CHECKING

from olat_mcp.cli import setup
from olat_mcp.cli.setup import image

if TYPE_CHECKING:
    import pytest

DIGEST = "sha256:" + "a" * 64


class Answer(io.BytesIO):
    """A urlopen answer with headers."""

    def __init__(self, body: bytes, headers: dict[str, str]) -> None:
        super().__init__(body)
        self.headers = Message()
        for key, value in headers.items():
            self.headers[key] = value


def test_latest_asks_ghcr_for_the_digest(monkeypatch: pytest.MonkeyPatch) -> None:
    seen: list[urllib.request.Request | str] = []

    def urlopen(request: urllib.request.Request | str, timeout: float) -> Answer:
        assert timeout > 0
        seen.append(request)
        if isinstance(request, str):
            return Answer(json.dumps({"token": "t"}).encode(), {})
        assert request.get_method() == "HEAD"
        assert request.headers["Authorization"] == "Bearer t"
        return Answer(b"", {"Docker-Content-Digest": DIGEST})

    monkeypatch.setattr(urllib.request, "urlopen", urlopen)
    assert image.latest() == f"patrickemoore/olat-mcp@{DIGEST}"
    assert len(seen) == 2
    assert seen[1].full_url.endswith(f"/manifests/{image.TAG}")  # type: ignore[union-attr]


def test_offline_falls_back_to_the_tag(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def offline() -> str:
        raise OSError

    monkeypatch.setattr(image, "latest", offline)
    assert setup.newest_image() == f"patrickemoore/olat-mcp:{image.TAG}"
    assert "release tag" in capsys.readouterr().err
