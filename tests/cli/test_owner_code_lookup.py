from __future__ import annotations

import getpass
import shutil
import subprocess
from typing import TYPE_CHECKING, Any

from olat_mcp.cli import owner_code

if TYPE_CHECKING:
    import pytest

URL = "https://olat-mcp-123.europe-west6.run.app"


def gcloud(monkeypatch: pytest.MonkeyPatch, returncode: int, stdout: str) -> list[list[str]]:
    calls: list[list[str]] = []

    def run(args: list[str], **_: Any) -> subprocess.CompletedProcess[str]:  # noqa: ANN401
        calls.append(args)
        return subprocess.CompletedProcess(args, returncode, stdout, "")

    monkeypatch.delenv(owner_code.ENV, raising=False)
    monkeypatch.setattr(shutil, "which", lambda name: f"/bin/{name}")
    monkeypatch.setattr(subprocess, "run", run)
    return calls


def test_reads_the_code_with_gcloud(monkeypatch: pytest.MonkeyPatch) -> None:
    calls = gcloud(monkeypatch, 0, "the-code\n")
    assert owner_code.owner_code(URL) == "the-code"
    assert calls == [["/bin/gcloud", *owner_code.where(URL)[1:]]]
    assert calls[0][-1] == "--project=123"


def test_asks_with_a_hint_when_gcloud_cannot_read_it(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    gcloud(monkeypatch, 1, "")
    monkeypatch.setattr(getpass, "getpass", lambda prompt: f"typed after {prompt}")
    assert owner_code.owner_code(URL) == f"typed after {owner_code.PROMPT}"
    assert "--secret=olat-mcp-owner-code --project=123" in capsys.readouterr().err


def test_skips_gcloud_for_an_unknown_url(monkeypatch: pytest.MonkeyPatch) -> None:
    calls = gcloud(monkeypatch, 0, "x")
    monkeypatch.setattr(getpass, "getpass", lambda _prompt: "typed")
    assert owner_code.owner_code("https://mcp.example.com") == "typed"
    assert calls == []


def test_gcloud_that_fails_to_start(monkeypatch: pytest.MonkeyPatch) -> None:
    gcloud(monkeypatch, 0, "x")

    def broken(*_: object, **__: object) -> None:
        raise OSError

    monkeypatch.setattr(subprocess, "run", broken)
    assert owner_code.from_gcloud(URL) is None
