"""A fake command runner that records calls and returns canned answers."""

from __future__ import annotations

import io
import urllib.request
from typing import TYPE_CHECKING

from olat_mcp.cli.setup.runner import SetupError

if TYPE_CHECKING:
    from collections.abc import Mapping, Sequence

    import pytest


class FakeRunner:
    def __init__(
        self, answers: Mapping[str, str | list[str]] | None = None, tools: set[str] | None = None
    ) -> None:
        self.answers = answers or {}
        self.tools = {"gcloud"} if tools is None else tools
        self.calls: list[str] = []
        self.envs: list[dict[str, str]] = []
        self.streamed: list[str] = []

    def run(
        self, args: Sequence[str], *, env: Mapping[str, str] | None = None, capture: bool = True
    ) -> str:
        line = " ".join(args)
        self.calls.append(line)
        self.envs.append(dict(env or {}))
        if not capture:
            self.streamed.append(line)
        for prefix, answer in self.answers.items():
            if line.startswith(prefix):
                value = answer.pop(0) if isinstance(answer, list) else answer
                if value == "FAIL":
                    msg = f"{prefix} failed"
                    raise SetupError(msg)
                return value
        return ""

    def which(self, name: str) -> str | None:
        return f"/bin/{name}" if name in self.tools else None


def serve(monkeypatch: pytest.MonkeyPatch, files: dict[str, bytes]) -> list[str]:
    """Answer urlopen from ``files`` (by URL suffix); return the URLs fetched."""
    fetched: list[str] = []

    def urlopen(url: str, timeout: float) -> io.BytesIO:
        assert timeout > 0
        fetched.append(url)
        return io.BytesIO(next(body for name, body in files.items() if url.endswith(name)))

    monkeypatch.setattr(urllib.request, "urlopen", urlopen)
    return fetched
